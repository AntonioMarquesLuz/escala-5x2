// Desenha a folha num canvas 2D (A4 deitado, 200 pontos por polegada) e a entrega ao aparelho.
// As medidas vêm de folha.js, as mesmas da conta de quantas pessoas cabem.
import { LARGURA, ALTURA, MARGEM, FONTE_MIN_PX, H } from './folha.js';

const LOGO = new URL('../../marca/logo-nome-escuro.svg', import.meta.url).href;
const LOGO_ALTURA = 79; // 10 mm a 200 pontos por polegada (DESIGN §7)
const COL_NOME = 230, COL_CIENTE = 130, DIAS = 7;
const COL_DIA = (LARGURA - 2 * MARGEM - COL_NOME - COL_CIENTE) / DIAS;
const TINTA = '#000', LINHA = 2;

let logo = null; // imagem pronta, ou null se não carregou
let preparando = null;

/** Carrega a Sora e o logo na partida, para o toque não esperar nada. */
export function prepararImagem() {
  preparando ??= Promise.all([
    document.fonts.load('600 26px Sora'), document.fonts.load('400 24px Sora'),
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { logo = img; resolve(); };
      img.onerror = () => resolve(); // sem logo, o cabeçalho escreve o nome da marca
      img.src = LOGO;
    }),
  ]).then(() => {}).catch(() => {});
  return preparando;
}

/** Texto que cabe na largura: encolhe até a letra mínima e, se ainda não couber, corta com reticências. */
function encaixar(ctx, texto, largura, tamanho, peso) {
  let t = tamanho;
  for (; t > FONTE_MIN_PX; t--) { ctx.font = `${peso} ${t}px ${ctx.familia}`; if (ctx.measureText(texto).width <= largura) return texto; }
  ctx.font = `${peso} ${FONTE_MIN_PX}px ${ctx.familia}`;
  if (ctx.measureText(texto).width <= largura) return texto;
  while (texto.length > 1 && ctx.measureText(texto + '…').width > largura) texto = texto.slice(0, -1);
  return texto + '…';
}

function texto(ctx, t, x, y, { largura, tamanho = FONTE_MIN_PX, peso = 400, alinhar = 'left' }) {
  ctx.textAlign = alinhar;
  ctx.fillText(largura ? encaixar(ctx, t, largura, tamanho, peso) : (ctx.font = `${peso} ${tamanho}px ${ctx.familia}`, t), x, y);
}

/** @param {HTMLCanvasElement} canvas @param {import('./folha.js').Folha} folha */
export function desenharFolha(canvas, folha) {
  canvas.width = LARGURA; canvas.height = ALTURA;
  const ctx = canvas.getContext('2d');
  const raiz = getComputedStyle(document.documentElement);
  ctx.familia = raiz.getPropertyValue('--fonte-texto').trim() || 'Sora, Arial, sans-serif';
  ctx.fillStyle = raiz.getPropertyValue('--cor-neutro-0').trim() || '#fff';
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = ctx.strokeStyle = TINTA; ctx.lineWidth = LINHA; ctx.textBaseline = 'alphabetic';

  // cabeçalho: logo (ou o nome da marca), loja, título e período, "parte n de m"
  const direita = LARGURA - MARGEM;
  let x = MARGEM;
  if (logo) {
    const largura = Math.round(LOGO_ALTURA * logo.naturalWidth / logo.naturalHeight);
    ctx.drawImage(logo, MARGEM, MARGEM, largura, LOGO_ALTURA);
    x += largura + 30;
  } else {
    texto(ctx, 'taina estenio', MARGEM, MARGEM + 52, { tamanho: 40, peso: 600 });
    x += 300;
  }
  texto(ctx, folha.loja, x, MARGEM + 40, { tamanho: 40, peso: 600, largura: direita - x - 300 });
  texto(ctx, `${folha.titulo} · ${folha.periodo}`, x, MARGEM + 84, { tamanho: 28, largura: direita - x - 300 });
  if (folha.parte) texto(ctx, `parte ${folha.parte.n} de ${folha.parte.de}`, direita, MARGEM + 40, { tamanho: 32, peso: 600, alinhar: 'right' });

  // tabela: coluna de nomes, 7 dias, "Ciente"
  const xs = [MARGEM, MARGEM + COL_NOME];
  for (let d = 1; d <= DIAS; d++) xs.push(xs[1] + d * COL_DIA);
  xs.push(direita); // xs[8] = início do "Ciente"
  const largura = direita - MARGEM;
  let y = MARGEM + H.cabecalho + H.espaco;
  const linhaH = (yy) => { ctx.beginPath(); ctx.moveTo(MARGEM, yy); ctx.lineTo(direita, yy); ctx.stroke(); };
  const coluna = (xx, y0, y1) => { ctx.beginPath(); ctx.moveTo(xx, y0); ctx.lineTo(xx, y1); ctx.stroke(); };
  const meio = (d) => xs[1] + (d + 0.5) * COL_DIA;
  const emDia = COL_DIA - 8;

  const topoTabela = y;
  const trechos = []; // trechos da grade vertical; a linha de hora noturna fica sem
  linhaH(y);
  texto(ctx, 'Pessoa', MARGEM + 10, y + 40, { tamanho: 26, peso: 600, largura: COL_NOME - 20 });
  folha.colunas.forEach((c, d) => {
    texto(ctx, c.rotulo, meio(d), y + 28, { tamanho: 26, peso: 600, alinhar: 'center', largura: emDia });
    if (c.feriado) texto(ctx, 'feriado', meio(d), y + 56, { tamanho: FONTE_MIN_PX, peso: 600, alinhar: 'center' });
  });
  texto(ctx, 'Ciente', xs[8] + COL_CIENTE / 2, y + 40, { tamanho: 26, peso: 600, alinhar: 'center' });
  trechos.push([y, y + H.cabecalhoTabela]); y += H.cabecalhoTabela; linhaH(y);

  for (const l of folha.linhas) {
    texto(ctx, l.nome, MARGEM + 10, y + 30, { tamanho: 26, peso: 600, largura: COL_NOME - 20 });
    texto(ctx, l.funcao, MARGEM + 10, y + 58, { largura: COL_NOME - 20 });
    l.celulas.forEach((linhas, d) => {
      const base = linhas.length === 1 ? y + 44 : y + 30;
      linhas.forEach((t, i) => texto(ctx, t, meio(d), base + i * 28, { alinhar: 'center', largura: emDia, tamanho: i ? FONTE_MIN_PX : 26 }));
    });
    trechos.push([y, y + H.pessoa]); y += H.pessoa;
    if (l.noturno) { texto(ctx, l.noturno, MARGEM + 10, y + 23, { largura: largura - 20 }); y += H.noturno; }
    linhaH(y);
  }

  const resumo = [['Trabalhando', folha.trabalhando.map(String)], ['Abre', folha.abre], ['Fecha', folha.fecha]];
  for (const [rotulo, valores] of resumo) {
    texto(ctx, rotulo, MARGEM + 10, y + 31, { tamanho: 26, peso: 600, largura: COL_NOME - 20 });
    valores.forEach((v, d) => texto(ctx, v, meio(d), y + 31, { alinhar: 'center', largura: emDia, peso: rotulo === 'Trabalhando' ? 600 : 400 }));
    trechos.push([y, y + H.resumo]); y += H.resumo; linhaH(y);
  }
  for (const [y0, y1] of trechos) xs.forEach((xx) => coluna(xx, y0, y1));
  coluna(MARGEM, topoTabela, y); coluna(direita, topoTabela, y);

  // pé da folha, rente à margem de baixo
  const yr = ALTURA - MARGEM - H.rodape;
  const metade = largura / 2;
  texto(ctx, 'Responsável:', MARGEM, yr + 26, {});
  const xr = MARGEM + ctx.measureText('Responsável: ').width;
  if (folha.rodape.responsavel) texto(ctx, folha.rodape.responsavel, xr, yr + 26, { largura: metade - (xr - MARGEM) - 30 });
  else { ctx.beginPath(); ctx.moveTo(xr, yr + 28); ctx.lineTo(MARGEM + metade - 30, yr + 28); ctx.stroke(); }
  texto(ctx, `Vigência: ${folha.rodape.vigencia}`, MARGEM + metade, yr + 26, { largura: metade });
  texto(ctx, folha.rodape.aviso, MARGEM, yr + 58, { largura });
  texto(ctx, folha.rodape.assinatura, MARGEM, yr + 90, { largura });
}

/** Desenha e entrega o PNG. Deve ser chamado dentro do toque. */
function paraBlob(folha) {
  const canvas = document.createElement('canvas');
  desenharFolha(canvas, folha);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** @returns {Promise<'compartilhada' | 'cancelada' | 'recusada'>} */
export async function compartilharFolha(folha) {
  try {
    const blob = await paraBlob(folha);
    if (!blob) return 'recusada';
    const files = [new File([blob], 'escala.png', { type: 'image/png' })];
    if (!navigator.canShare || !navigator.canShare({ files })) return 'recusada';
    await navigator.share({ files, title: 'Escala da semana' });
    return 'compartilhada';
  } catch (e) {
    return e?.name === 'AbortError' ? 'cancelada' : 'recusada';
  }
}

/** Mostra a imagem pronta num <img> com endereço blob:, para a pessoa imprimir de lá. */
export function abrirParaImprimir(folha) {
  paraBlob(folha).then((blob) => {
    if (!blob) return;
    let img = document.getElementById('imagem-pronta');
    if (!img) {
      img = document.createElement('img');
      img.id = 'imagem-pronta';
      img.alt = 'Folha da escala pronta para imprimir';
      document.getElementById('tela').append(img);
    } else URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(blob);
  });
}
