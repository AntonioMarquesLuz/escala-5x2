// Desenha a folha num canvas 2D (A4 deitado, 200 pontos por polegada) e a entrega ao aparelho.
// As medidas vêm de folha.js, as mesmas da conta de quantas pessoas cabem.
import { LARGURA, ALTURA, MARGEM, FONTE_MIN_PX, H } from './folha.js';
import { partesDaFolhaDoContador } from './folha-contador.js';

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

/** "A, B, C" em até duas linhas, quebrando entre um nome e outro; o que a segunda linha não comportar `texto` termina com "…". */
export function emDuasLinhas(ctx, t, largura) {
  ctx.font = `400 ${FONTE_MIN_PX}px ${ctx.familia}`;
  if (ctx.measureText(t).width <= largura) return [t];
  const nomes = t.split(', ');
  let n = 1;
  while (n < nomes.length - 1 && ctx.measureText(`${nomes.slice(0, n + 1).join(', ')},`).width <= largura) n++;
  return [`${nomes.slice(0, n).join(', ')},`, nomes.slice(n).join(', ')];
}

function texto(ctx, t, x, y, { largura, tamanho = FONTE_MIN_PX, peso = 400, alinhar = 'left' }) {
  ctx.textAlign = alinhar;
  ctx.fillText(largura ? encaixar(ctx, t, largura, tamanho, peso) : (ctx.font = `${peso} ${tamanho}px ${ctx.familia}`, t), x, y);
}

/** Prepara o canvas e desenha o cabeçalho: logo (ou o nome da marca), loja, segunda linha e "parte n de m". */
function prepararFolha(canvas, loja, segundaLinha, parte) {
  canvas.width = LARGURA; canvas.height = ALTURA;
  const ctx = canvas.getContext('2d');
  const raiz = getComputedStyle(document.documentElement);
  ctx.familia = raiz.getPropertyValue('--fonte-texto').trim() || 'Sora, Arial, sans-serif';
  ctx.fillStyle = raiz.getPropertyValue('--cor-neutro-0').trim() || '#fff';
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = ctx.strokeStyle = TINTA; ctx.lineWidth = LINHA; ctx.textBaseline = 'alphabetic';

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
  texto(ctx, loja, x, MARGEM + 40, { tamanho: 40, peso: 600, largura: direita - x - 300 });
  texto(ctx, segundaLinha, x, MARGEM + 84, { tamanho: 28, largura: direita - x - 300 });
  if (parte) texto(ctx, `parte ${parte.n} de ${parte.de}`, direita, MARGEM + 40, { tamanho: 32, peso: 600, alinhar: 'right' });
  return ctx;
}

/** As duas últimas linhas do pé: aviso e assinatura, rente à margem de baixo. */
function avisoEAssinatura(ctx, rodape) {
  const yr = ALTURA - MARGEM - H.rodape, largura = LARGURA - 2 * MARGEM;
  texto(ctx, rodape.aviso, MARGEM, yr + 58, { largura });
  texto(ctx, rodape.assinatura, MARGEM, yr + 90, { largura });
}

/** @param {HTMLCanvasElement} canvas @param {import('./folha.js').Folha} folha */
export function desenharFolha(canvas, folha) {
  const ctx = prepararFolha(canvas, folha.loja, `${folha.titulo} · ${folha.periodo}`, folha.parte);
  const direita = LARGURA - MARGEM;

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
    texto(ctx, `${c.dia} ${c.data}`, meio(d), y + 28, { tamanho: 26, peso: 600, alinhar: 'center', largura: emDia });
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

  const resumo = [['Trabalhando', folha.trabalhando.map(String), false], ['Abre', folha.abre, true], ['Fecha', folha.fecha, true]];
  for (const [rotulo, valores, lista] of resumo) {
    texto(ctx, rotulo, MARGEM + 10, y + (lista ? 41 : 31), { tamanho: 26, peso: 600, largura: COL_NOME - 20 });
    valores.forEach((v, d) => {
      if (!lista) return texto(ctx, v, meio(d), y + 31, { alinhar: 'center', largura: emDia, peso: 600 });
      const linhas = emDuasLinhas(ctx, v, emDia);
      return linhas.forEach((t, i) => texto(ctx, t, meio(d), linhas.length === 1 ? y + 40 : y + 27 + i * 26, { alinhar: 'center', largura: emDia }));
    });
    const altura = lista ? H.lista : H.resumo;
    trechos.push([y, y + altura]); y += altura; linhaH(y);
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
  texto(ctx, folha.rodape.vigencia, MARGEM + metade, yr + 26, { largura: metade });
  avisoEAssinatura(ctx, folha.rodape);
}

const GAP_COLUNAS = 80, ENTRELINHA = 38, ANTES_DO_TITULO = 20, RECUO = 24, PASSO_DA_PAUTA = 56;

/** Quebra o texto entre palavras para caber na largura; a continuação começa RECUO mais à direita. */
function quebrar(ctx, t, largura) {
  const linhas = [];
  let atual = '';
  for (const palavra of t.split(' ')) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (atual && ctx.measureText(tentativa).width > largura - (linhas.length ? RECUO : 0)) { linhas.push(atual); atual = palavra; }
    else atual = tentativa;
  }
  return [...linhas, atual];
}

/** @param {HTMLCanvasElement} canvas @param {ReturnType<typeof import('./folha-contador.js').folhaDoContador>} folha */
export function desenharFolhaDoContador(canvas, folha) {
  const ctx = prepararFolha(canvas, folha.loja, folha.titulo, null);
  const largura = (LARGURA - 2 * MARGEM - GAP_COLUNAS) / 2;
  const topo = MARGEM + H.cabecalho + H.espaco, fundo = ALTURA - MARGEM - H.rodape - H.espaco;
  let coluna = 0, y = null; // y: linha de base anterior; null no alto da coluna
  const x = () => MARGEM + coluna * (largura + GAP_COLUNAS);
  // linha de base da próxima linha, ou null quando as duas colunas acabaram; "reserva" é o espaço pedido para o que vem logo abaixo
  const descer = (passo, reserva = 0) => {
    let b = y === null ? topo + 28 : y + passo;
    if (b + reserva > fundo && y !== null) { coluna++; y = null; b = topo + 28; }
    // shortcut: o que passa das duas colunas não é desenhado (só com dezenas de faixas de pico); a folha impressa mostra tudo
    if (coluna > 1) return null;
    return (y = b);
  };

  for (const parte of partesDaFolhaDoContador(folha)) {
    // o título não fica sozinho no pé da coluna: desce junto com a primeira linha (ou a primeira pauta)
    const b = descer(ENTRELINHA + (y === null ? 0 : ANTES_DO_TITULO), parte.linhas.length > 0 ? ENTRELINHA : PASSO_DA_PAUTA);
    if (b === null) return avisoEAssinatura(ctx, folha.rodape);
    texto(ctx, parte.titulo, x(), b, { tamanho: 28, peso: 600, largura });
    for (const linha of parte.linhas) {
      ctx.font = `400 26px ${ctx.familia}`;
      for (const [i, pedaco] of quebrar(ctx, linha, largura).entries()) {
        const bl = descer(ENTRELINHA);
        if (bl === null) return avisoEAssinatura(ctx, folha.rodape);
        texto(ctx, pedaco, x() + (i ? RECUO : 0), bl, { tamanho: 26, largura: largura - (i ? RECUO : 0) });
      }
    }
    for (let i = 0; i < parte.emBranco; i++) {
      const bl = descer(PASSO_DA_PAUTA);
      if (bl === null) return avisoEAssinatura(ctx, folha.rodape);
      ctx.beginPath(); ctx.moveTo(x(), bl); ctx.lineTo(x() + largura, bl); ctx.stroke();
    }
  }
  avisoEAssinatura(ctx, folha.rodape);
}

/** Desenha e entrega o PNG. Deve ser chamado dentro do toque. */
function paraBlob(desenhar, folha) {
  const canvas = document.createElement('canvas');
  desenhar(canvas, folha);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** @returns {Promise<'compartilhada' | 'cancelada' | 'recusada'>} */
async function compartilhar(desenhar, folha, arquivo, titulo) {
  try {
    const blob = await paraBlob(desenhar, folha);
    if (!blob) return 'recusada';
    const files = [new File([blob], arquivo, { type: 'image/png' })];
    if (!navigator.canShare || !navigator.canShare({ files })) return 'recusada';
    await navigator.share({ files, title: titulo });
    return 'compartilhada';
  } catch (e) {
    return e?.name === 'AbortError' ? 'cancelada' : 'recusada';
  }
}

export function compartilharFolha(folha) { return compartilhar(desenharFolha, folha, 'escala.png', 'Escala da semana'); }

export function compartilharFolhaDoContador(folha) {
  return compartilhar(desenharFolhaDoContador, folha, 'folha-contador.png', 'Folha para o contador');
}

/** Mostra a imagem pronta num <img> com endereço blob:, para a pessoa imprimir de lá. Devolve false quando a imagem não saiu. */
export async function abrirParaImprimir(folha, desenhar = desenharFolha, alt = 'Folha da escala pronta para imprimir') {
  let blob;
  try { blob = await paraBlob(desenhar, folha); } catch { return false; } // o desenho que falha vira o aviso de quem chamou
  if (!blob) return false;
  let img = document.getElementById('imagem-pronta');
  if (!img) {
    img = document.createElement('img');
    img.id = 'imagem-pronta';
    document.getElementById('tela').append(img);
  } else URL.revokeObjectURL(img.src);
  img.alt = alt;
  img.onload = () => img.scrollIntoView({ block: 'start' });
  img.src = URL.createObjectURL(blob);
  return true;
}
