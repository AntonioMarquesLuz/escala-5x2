// Desenha a folha num canvas 2D (A4 deitado, 200 pontos por polegada) e a entrega ao aparelho.
// Alturas e quebras de linha vêm de folha.js, medidas no próprio canvas. A folha só cabe com certeza
// quando partirEmPartes recebeu a mesma medida do canvas; com a medida aproximada, quase sempre cabe, mas não sempre.
import {
  LARGURA, ALTURA, MARGEM, FONTE_MIN_PX, COL, TAM, LARGURA_TOPO, LARGURA_NOME, LARGURA_DIA, LARGURA_NOTURNO, RODAPE, ESPACO_DO_RODAPE,
  entrelinha, alturaDoTopo, alturasFixas, alturasDasLinhas, linhasDaLoja, linhasDoNome, linhasDaFuncao, linhasDoNoturno, linhasDaLista,
} from './folha.js';
import { partesDaFolhaDoContador } from './folha-contador.js';

const TINTA = '#000', LINHA = 2, LINHA_GROSSA = 5;
// Letra em pixels (8 pt = 23 px), na proporção do mockup aprovado; nome, loja e linha da semana seguem TAM, de folha.js.
const PX = { rotulo: 25, dia: 30, data: 24, hora: 33, numero: 29, parte: 25, rodape: 25 };
const NEGRITO = 600, FORTE = 700;
const TRACO_DO_RESPONSAVEL = 551; // 70 mm

let preparando = null;

/** Carrega a Sora na partida, para o toque não esperar nada. */
export function prepararImagem() {
  preparando ??= Promise.all([document.fonts.load('600 26px Sora'), document.fonts.load('400 24px Sora')]).then(() => {}).catch(() => {});
  return preparando;
}

const fonte = (ctx, px, peso) => { ctx.font = `${peso} ${px}px ${ctx.familia}`; };
/** A medida de folha.js, `(texto, px, peso) => largura`, feita no canvas. */
const medidaDo = (ctx) => (t, px, peso = 400) => { fonte(ctx, px, peso); return ctx.measureText(t).width; };
const familiaDaFonte = () => getComputedStyle(document.documentElement).getPropertyValue('--fonte-texto').trim() || 'Sora, Arial, sans-serif';

/** A medida do desenho, para partirEmPartes dividir a folha com a mesma régua (a aproximada às vezes mede menos). */
export function medidaDaImagem() {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.familia = familiaDaFonte();
  return medidaDo(ctx);
}

/** Uma linha com o meio das maiúsculas em `y`. Se não couber na largura, a letra encolhe até caber, nunca abaixo de FONTE_MIN_PX; nada é cortado. */
function escrever(ctx, t, x, y, { px = FONTE_MIN_PX, peso = 400, alinhar = 'center', largura = Infinity } = {}) {
  fonte(ctx, px, peso);
  while (px > FONTE_MIN_PX && ctx.measureText(t).width > largura) fonte(ctx, --px, peso);
  ctx.textAlign = alinhar;
  ctx.fillText(t, x, y + 0.35 * px);
  return ctx.measureText(t).width;
}

/** Linhas `{ t, px, peso }` umas sob as outras, cada uma na entrelinha do seu tamanho, centralizadas em (x, meio). Devolve o meio de cada uma. */
function empilhar(ctx, x, meio, linhas, largura) {
  let y = meio - linhas.reduce((s, l) => s + entrelinha(l.px ?? FONTE_MIN_PX), 0) / 2;
  return linhas.map((l) => {
    const h = entrelinha(l.px ?? FONTE_MIN_PX), centro = y + h / 2;
    escrever(ctx, l.t, x, centro, { ...l, largura });
    y += h;
    return centro;
  });
}

function traco(ctx, x0, y0, x1, y1, largura = LINHA) {
  ctx.lineWidth = largura;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

/** Canvas do tamanho da folha, papel branco e tinta preta. */
function prepararFolha(canvas) {
  canvas.width = LARGURA; canvas.height = ALTURA;
  const ctx = canvas.getContext('2d');
  const raiz = getComputedStyle(document.documentElement);
  ctx.familia = familiaDaFonte();
  ctx.cinza = raiz.getPropertyValue('--impressao-cinza').trim() || 'dimgray';
  ctx.tracejado = raiz.getPropertyValue('--impressao-tracejado').trim() || 'darkgray';
  ctx.fillStyle = raiz.getPropertyValue('--cor-neutro-0').trim() || '#fff';
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = ctx.strokeStyle = TINTA; ctx.lineWidth = LINHA; ctx.textBaseline = 'alphabetic';
  return ctx;
}

/** Topo centralizado, sem logo: loja em até 2 linhas; abaixo, o título em negrito e o resto ao lado; "parte n de m" num quadro à direita. */
function topo(ctx, medir, loja, titulo, resto, parte) {
  const { tamanho, linhas } = linhasDaLoja(loja, medir);
  let y = MARGEM;
  for (const l of linhas) {
    escrever(ctx, l, LARGURA / 2, y + entrelinha(tamanho) / 2, { px: tamanho, peso: NEGRITO, largura: LARGURA_TOPO });
    y += entrelinha(tamanho);
  }
  const meio = y + entrelinha(TAM.subtitulo) / 2, px = TAM.subtitulo;
  const wt = medir(titulo, px, NEGRITO), x = (LARGURA - wt - (resto ? medir(resto, px) : 0)) / 2;
  escrever(ctx, titulo, x, meio, { px, peso: NEGRITO, alinhar: 'left' });
  if (resto) escrever(ctx, resto, x + wt, meio, { px, alinhar: 'left' });
  if (!parte) return;
  const t = `parte ${parte.n} de ${parte.de}`, folga = 12, h = 44, w = medir(t, PX.parte, NEGRITO) + 2 * folga;
  ctx.lineWidth = LINHA; ctx.strokeRect(LARGURA - MARGEM - w, MARGEM, w, h);
  escrever(ctx, t, LARGURA - MARGEM - folga, MARGEM + h / 2, { px: PX.parte, peso: NEGRITO, alinhar: 'right' });
}

/** Pé, rente à margem de baixo: "Responsável" e "Vigência" (só na escala); abaixo, menores, o aviso e o crédito. */
function rodape(ctx, { responsavel, vigencia, aviso, assinatura }) {
  const y = ALTURA - MARGEM - RODAPE, metade = (LARGURA - 2 * MARGEM) / 2, direita = LARGURA - MARGEM;
  if (vigencia) {
    const xr = MARGEM + escrever(ctx, 'Responsável: ', MARGEM, y + 30, { px: PX.rodape, alinhar: 'left' });
    if (responsavel) escrever(ctx, responsavel, xr, y + 30, { px: PX.rodape, alinhar: 'left', largura: metade - (xr - MARGEM) - 30 });
    else traco(ctx, xr, y + 41, xr + TRACO_DO_RESPONSAVEL, y + 41);
    escrever(ctx, vigencia, direita, y + 30, { px: PX.rodape, alinhar: 'right', largura: metade - 30 });
  }
  escrever(ctx, aviso, MARGEM, y + 76, { alinhar: 'left', largura: metade - 30 });
  escrever(ctx, assinatura, direita, y + 76, { alinhar: 'right', largura: metade - 30 });
}

/** @param {HTMLCanvasElement} canvas @param {import('./folha.js').Folha} folha */
export function desenharFolha(canvas, folha) {
  const ctx = prepararFolha(canvas), medir = medidaDo(ctx);
  const fixas = alturasFixas(folha, medir), alturas = alturasDasLinhas(folha, medir);
  topo(ctx, medir, folha.loja, folha.titulo, ` · ${folha.periodo}`, folha.parte);

  // colunas: pessoa, 7 dias, "Ciente"; xs[8] é o início do "Ciente"
  const direita = LARGURA - MARGEM, xs = [MARGEM];
  for (const w of [COL.nome, ...Array(7).fill(COL.dia), COL.ciente]) xs.push(xs.at(-1) + w);
  const meio = (d) => xs[1] + (d + 0.5) * COL.dia, xNome = MARGEM + COL.nome / 2, xCiente = xs[8] + COL.ciente / 2;
  const linhaH = (y, largura) => traco(ctx, MARGEM, y, direita, y, largura);
  const comGrade = []; // faixas com a grade entre os dias; a sublinha da hora noturna fica sem

  const topoDaTabela = MARGEM + fixas.topo;
  let y = topoDaTabela;
  linhaH(y);
  const meioDoCabecalho = y + fixas.cabecalho / 2;
  escrever(ctx, 'Pessoa', xNome, meioDoCabecalho, { px: PX.rotulo, peso: NEGRITO, largura: LARGURA_NOME });
  escrever(ctx, 'Ciente', xCiente, meioDoCabecalho, { px: PX.rotulo, peso: NEGRITO, largura: COL.ciente - 8 });
  folha.colunas.forEach((c, d) => {
    const pilha = [{ t: c.dia, px: PX.dia, peso: FORTE }, { t: c.data, px: PX.data }];
    if (c.feriado) pilha.push({ t: 'FERIADO', peso: NEGRITO });
    const centros = empilhar(ctx, meio(d), meioDoCabecalho, pilha, LARGURA_DIA);
    if (!c.feriado) return;
    const w = medir('FERIADO', FONTE_MIN_PX, NEGRITO) + 16, h = entrelinha(FONTE_MIN_PX);
    ctx.lineWidth = LINHA; ctx.strokeRect(meio(d) - w / 2, centros[2] - h / 2, w, h);
  });
  comGrade.push([y, y + fixas.cabecalho]); y += fixas.cabecalho;

  folha.linhas.forEach((l, i) => {
    linhaH(y, i ? LINHA : LINHA_GROSSA);
    const { principal, sub } = alturas[i], meioDaLinha = y + principal / 2;
    // com a linha baixa (15 pessoas), o horário diminui para deixar 3 px de ar em cima e embaixo da célula
    const hora = Math.min(PX.hora, Math.floor((principal - entrelinha(FONTE_MIN_PX) - 6) / 1.2));
    // nome e função no meio da faixa inteira da pessoa (com a sublinha noturna, se houver)
    const nome = linhasDoNome(l.nome, medir);
    empilhar(ctx, xNome, y + (principal + sub) / 2, [
      ...nome.linhas.map((t) => ({ t, px: nome.tamanho, peso: NEGRITO })), ...linhasDaFuncao(l.funcao, medir).map((t) => ({ t })),
    ], LARGURA_NOME);
    l.celulas.forEach((celula, d) => {
      // horário começa com dígito; o resto é rótulo (Folga, Não pode, Sem turno)
      if (/^\d/.test(celula[0])) {
        empilhar(ctx, meio(d), meioDaLinha, [{ t: celula[0], px: hora, peso: FORTE }, ...celula.slice(1).map((t) => ({ t }))], LARGURA_DIA);
        return;
      }
      ctx.fillStyle = ctx.cinza; ctx.letterSpacing = '5px';
      escrever(ctx, celula[0].toUpperCase(), meio(d), meioDaLinha, { peso: NEGRITO, largura: LARGURA_DIA });
      ctx.fillStyle = TINTA; ctx.letterSpacing = '0px';
    });
    comGrade.push([y, y + principal]); y += principal;
    if (!l.noturno) return;
    ctx.strokeStyle = ctx.tracejado; ctx.setLineDash([8, 6]);
    traco(ctx, xs[1], y, xs[8], y);
    ctx.strokeStyle = TINTA; ctx.setLineDash([]);
    empilhar(ctx, (xs[1] + xs[8]) / 2, y + sub / 2, linhasDoNoturno(l.noturno, medir).map((t) => ({ t })), LARGURA_NOTURNO);
    y += sub;
  });

  const lista = (valores) => valores.map((v) => linhasDaLista(v, LARGURA_DIA, FONTE_MIN_PX, medir).map((t) => ({ t })));
  const totais = [
    ['Trabalhando', fixas.trabalhando, folha.trabalhando.map((n) => [{ t: String(n), px: PX.numero, peso: FORTE }])],
    ['Abre', fixas.abre, lista(folha.abre)], ['Fecha', fixas.fecha, lista(folha.fecha)],
  ];
  totais.forEach(([rotulo, altura, pilhas], i) => {
    linhaH(y, i ? LINHA : LINHA_GROSSA);
    escrever(ctx, rotulo, xNome, y + altura / 2, { px: PX.rotulo, peso: NEGRITO, largura: LARGURA_NOME });
    pilhas.forEach((p, d) => empilhar(ctx, meio(d), y + altura / 2, p, LARGURA_DIA));
    comGrade.push([y, y + altura]); y += altura;
  });
  linhaH(y);
  for (const [y0, y1] of comGrade) xs.slice(2, 8).forEach((x) => traco(ctx, x, y0, x, y1));
  for (const x of [xs[0], xs[1], xs[8], xs[9]]) traco(ctx, x, topoDaTabela, x, y);

  rodape(ctx, folha.rodape);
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
  const ctx = prepararFolha(canvas), medir = medidaDo(ctx);
  topo(ctx, medir, folha.loja, folha.titulo, '', null);
  const largura = (LARGURA - 2 * MARGEM - GAP_COLUNAS) / 2;
  const alto = MARGEM + alturaDoTopo(folha.loja, medir), fundo = ALTURA - MARGEM - RODAPE - ESPACO_DO_RODAPE;
  let coluna = 0, y = null; // y: meio da linha anterior; null no alto da coluna
  const x = () => MARGEM + coluna * (largura + GAP_COLUNAS);
  // meio da próxima linha, ou null quando as duas colunas acabaram; "reserva" é o espaço pedido para o que vem logo abaixo
  const descer = (passo, reserva = 0) => {
    let b = y === null ? alto + ENTRELINHA / 2 : y + passo;
    if (b + reserva > fundo && y !== null) { coluna++; y = null; b = alto + ENTRELINHA / 2; }
    // shortcut: o que passa das duas colunas não é desenhado (só com dezenas de faixas de pico); a folha impressa mostra tudo
    if (coluna > 1) return null;
    return (y = b);
  };

  for (const parte of partesDaFolhaDoContador(folha)) {
    // o título não fica sozinho no pé da coluna: desce junto com a primeira linha (ou a primeira pauta)
    const b = descer(ENTRELINHA + (y === null ? 0 : ANTES_DO_TITULO), parte.linhas.length > 0 ? ENTRELINHA : PASSO_DA_PAUTA);
    if (b === null) return rodape(ctx, folha.rodape);
    escrever(ctx, parte.titulo, x(), b, { px: TAM.subtitulo, peso: NEGRITO, alinhar: 'left', largura });
    for (const linha of parte.linhas) {
      fonte(ctx, 26, 400);
      for (const [i, pedaco] of quebrar(ctx, linha, largura).entries()) {
        const bl = descer(ENTRELINHA);
        if (bl === null) return rodape(ctx, folha.rodape);
        escrever(ctx, pedaco, x() + (i ? RECUO : 0), bl, { px: 26, alinhar: 'left', largura: largura - (i ? RECUO : 0) });
      }
    }
    for (let i = 0; i < parte.emBranco; i++) {
      const bl = descer(PASSO_DA_PAUTA);
      if (bl === null) return rodape(ctx, folha.rodape);
      traco(ctx, x(), bl, x() + largura, bl);
    }
  }
  rodape(ctx, folha.rodape);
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
