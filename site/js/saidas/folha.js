// Medidas e divisão em partes da folha impressa por imagem. Módulo puro: sem DOM nem canvas.
import { CONFIG } from '../config.js';
import { ROTULOS } from '../motor/apresentacao.js';

/** @typedef {{ titulo: string, loja: string, periodo: string,
 *    parte: { n: number, de: number } | null,
 *    colunas: { dia: string, data: string, feriado: boolean }[],
 *    linhas: { nome: string, funcao: string, celulas: string[][], noturno: string | null }[],
 *    trabalhando: number[], abre: string[], fecha: string[],
 *    rodape: { responsavel: string, vigencia: string, aviso: string, assinatura: string } }} Folha */

// A4 deitado a 200 pontos por polegada; 10 mm de margem; 8 pt = 22,2 px, então 23 px é o piso.
// 23 e não 24: a 24 px a linha do almoço mais larga (260,9 px) passa da coluna do dia (252,1 px) e sai cortada.
export const LARGURA = 2339, ALTURA = 1654, MARGEM = 79, FONTE_MIN_PX = 23;
export const ASSINATURA = 'Taina Estenio — Gestão, Comunicação & Vendas';

// Colunas da tabela, em pixels da imagem: 254 + 7 × 261 + 100 = 2181, a largura entre as margens.
export const COL = { nome: 254, ciente: 100, dia: 261 };
// Largura útil do texto dentro de cada tipo de célula (folga lateral de 10 px na pessoa, 4 px em cada lado no dia).
export const LARGURA_NOME = COL.nome - 20, LARGURA_DIA = COL.dia - 8, LARGURA_NOTURNO = 7 * COL.dia - 20;
// O topo é centralizado: deixa espaço dos dois lados para o quadro "parte n de m".
export const LARGURA_TOPO = LARGURA - 2 * MARGEM - 2 * 260;
// Tamanhos de letra em pixels. Nome da loja e nome da pessoa encolhem até FONTE_MIN_PX antes de passar de 2 linhas.
export const TAM = { loja: 44, subtitulo: 28, nome: 26 };
const MAX_LINHAS = 2, PESO_TITULO = 600;

// Alturas em pixels da imagem. O desenho usa exatamente estas.
const CABECALHO = 104, // dia, data e a etiqueta FERIADO
  MIN_PESSOA = 68, MAX_PESSOA = 110, // célula de trabalho: horário e almoço
  RESPIRO_DA_PESSOA = 8, RESPIRO_NOTURNO = 12, RESPIRO_TOTAL = 16;
export const ESPACO_DO_RODAPE = 24, RODAPE = 96;
const DISPONIVEL = ALTURA - 2 * MARGEM;

/** Distância entre duas linhas de base de um texto desse tamanho. */
export const entrelinha = (px) => Math.round(px * 1.2);

/** Largura de um texto quando não há canvas para medir: aproximação, quase sempre maior que a medida real na Sora, mas não sempre (maiúsculas largas passam dela). */
export const larguraAproximada = (texto, px, peso = 400) => texto.length * px * 0.62 * (peso >= 600 ? 1.06 : 1);

/** Quebra entre palavras. Uma palavra maior que a largura fica sozinha na linha: nunca é cortada. */
export function linhasDoTexto(texto, largura, px, medir = larguraAproximada, peso = 400) {
  const linhas = [];
  let atual = '';
  for (const palavra of texto.split(' ').filter(Boolean)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (atual && medir(tentativa, px, peso) > largura) { linhas.push(atual); atual = palavra; } else atual = tentativa;
  }
  return atual ? [...linhas, atual] : linhas;
}

/** Maior letra, de `de` até `ate`, em que o texto cabe em `max` linhas; no mínimo, as linhas que precisar (nunca corta). */
export function ajustarEmLinhas(texto, largura, medir, { de, ate = FONTE_MIN_PX, peso = 400, max = MAX_LINHAS }) {
  let tamanho = de, linhas = linhasDoTexto(texto, largura, tamanho, medir, peso);
  while (linhas.length > max && tamanho > ate) linhas = linhasDoTexto(texto, largura, --tamanho, medir, peso);
  return { tamanho, linhas };
}

const NBSP = '\u00A0';
/** "A, B, C" quebrado entre um nome e outro, com a vírgula no fim da linha; o nome só se parte (entre palavras) se não couber sozinho. */
export function linhasDaLista(texto, largura, px, medir = larguraAproximada) {
  const unidos = texto.split(', ').map((n) => n.replaceAll(' ', NBSP)).join(', ');
  return linhasDoTexto(unidos, largura, px, medir).flatMap((l) => {
    const linha = l.replaceAll(NBSP, ' ');
    return medir(linha, px) > largura ? linhasDoTexto(linha, largura, px, medir) : [linha];
  });
}

export const linhasDaLoja = (loja, medir = larguraAproximada) =>
  ajustarEmLinhas(loja, LARGURA_TOPO, medir, { de: TAM.loja, peso: PESO_TITULO });
export const linhasDoNome = (nome, medir = larguraAproximada) =>
  ajustarEmLinhas(nome, LARGURA_NOME, medir, { de: TAM.nome, peso: PESO_TITULO });
export const linhasDaFuncao = (funcao, medir = larguraAproximada) => linhasDoTexto(funcao, LARGURA_NOME, FONTE_MIN_PX, medir);
export const linhasDoNoturno = (texto, medir = larguraAproximada) => linhasDoTexto(texto, LARGURA_NOTURNO, FONTE_MIN_PX, medir);

/** Loja em 1 ou 2 linhas, a linha da semana (ou o título) e o respiro antes da tabela. */
export const alturaDoTopo = (loja, medir = larguraAproximada) => {
  const { tamanho, linhas } = linhasDaLoja(loja, medir);
  return linhas.length * entrelinha(tamanho) + entrelinha(TAM.subtitulo) + 24;
};
const alturaDoTotal = (linhas) => linhas * entrelinha(FONTE_MIN_PX) + RESPIRO_TOTAL;
const alturaDaLista = (valores, medir) => alturaDoTotal(Math.max(...valores.map((v) => linhasDaLista(v, LARGURA_DIA, FONTE_MIN_PX, medir).length)));

/** Alturas do que não é pessoa: topo (a loja em 1 ou 2 linhas), cabeçalho, totais (Abre e Fecha crescem com os nomes) e rodapé. */
export function alturasFixas(folha, medir = larguraAproximada) {
  const f = {
    topo: alturaDoTopo(folha.loja, medir), cabecalho: CABECALHO, trabalhando: alturaDoTotal(1),
    abre: alturaDaLista(folha.abre, medir), fecha: alturaDaLista(folha.fecha, medir), espaco: ESPACO_DO_RODAPE, rodape: RODAPE,
  };
  return { ...f, soma: Object.values(f).reduce((a, b) => a + b, 0) };
}

// O fixo de uma folha comum (loja em 1 linha, nomes de Abre e Fecha em 1 linha): ela fixa quantas pessoas cabem.
const FIXO_COMUM = alturaDoTopo('Loja', larguraAproximada) + CABECALHO + 3 * alturaDoTotal(1) + ESPACO_DO_RODAPE + RODAPE;

/** Altura da linha de uma pessoa (sem nome em 2 linhas nem hora noturna) numa parte com `n` pessoas: maior com poucas; com 15, a mínima. */
export function alturaDaPessoa(n) {
  return Math.min(MAX_PESSOA, Math.max(MIN_PESSOA, Math.floor((DISPONIVEL - FIXO_COMUM) / Math.max(n, 1))));
}

/** O que a linha de uma pessoa pede no mínimo: o bloco do nome e da função, ou a célula de trabalho, o que for maior; e a sublinha noturna. */
function medidasDaLinha(linha, medir) {
  const nome = linhasDoNome(linha.nome, medir);
  const nomeEFuncao = nome.linhas.length * entrelinha(nome.tamanho) + linhasDaFuncao(linha.funcao, medir).length * entrelinha(FONTE_MIN_PX) + RESPIRO_DA_PESSOA;
  const sub = linha.noturno ? linhasDoNoturno(linha.noturno, medir).length * entrelinha(FONTE_MIN_PX) + RESPIRO_NOTURNO : 0;
  return { principal: Math.max(MIN_PESSOA, nomeEFuncao), sub };
}

export function alturaDaLinha(linha, medir = larguraAproximada) {
  const { principal, sub } = medidasDaLinha(linha, medir);
  return principal + sub;
}

/** Altura final de cada pessoa: esticada até `alturaDaPessoa(n)`; se não couber, até a maior altura que cabe; senão, o mínimo que ela pede. */
export function alturasDasLinhas(folha, medir = larguraAproximada) {
  const minimas = folha.linhas.map((l) => medidasDaLinha(l, medir));
  const livre = DISPONIVEL - alturasFixas(folha, medir).soma;
  const soma = (ms) => ms.reduce((s, m) => s + m.principal + m.sub, 0);
  for (let alvo = alturaDaPessoa(minimas.length); alvo > MIN_PESSOA; alvo--) {
    const esticadas = minimas.map((m) => ({ ...m, principal: Math.max(m.principal, alvo) }));
    if (soma(esticadas) <= livre) return esticadas;
  }
  return minimas;
}

/** @param {Folha} folha */
export function alturaDaFolha(folha, medir = larguraAproximada) {
  return alturasFixas(folha, medir).soma + alturasDasLinhas(folha, medir).reduce((s, m) => s + m.principal + m.sub, 0);
}

/** @param {Folha} folha @returns {Folha[]} */
export function partirEmPartes(folha, medir = larguraAproximada) {
  const grupos = [[]];
  for (const linha of folha.linhas) {
    const grupo = grupos.at(-1);
    if (grupo.length && alturaDaFolha({ ...folha, linhas: [...grupo, linha] }, medir) > DISPONIVEL) grupos.push([]);
    grupos.at(-1).push(linha);
  }
  if (grupos.length === 1) return [{ ...folha, parte: null, linhas: grupos[0] }];
  return grupos.map((linhas, i) => ({ ...folha, parte: { n: i + 1, de: grupos.length }, linhas }));
}

const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const primeiroNome = (nome) => nome.trim().split(/\s+/)[0];

/** Como `nome` aparece em Abre e Fecha: só o primeiro nome; o nome inteiro se outra pessoa de `todos` tem o mesmo primeiro nome (sem diferença de maiúscula e acento). */
export function nomeNaLista(nome, todos) {
  const primeiro = primeiroNome(nome), chave = semAcento(primeiro);
  return primeiro && todos.filter((n) => semAcento(primeiroNome(n)) === chave).length === 1 ? primeiro : nome;
}

/** Folha da semana a partir do modelo da tela. @returns {Folha} */
export function folhaDaSemana(nomeDaLoja, modelo, semana, config = CONFIG) {
  const { periodo, dias } = modelo;
  // Abre e Fecha com o primeiro nome: num bar todos abrem e fecham, e o nome inteiro faria a semana sair em duas partes
  const todos = modelo.pessoas.map((p) => p.nome);
  const juntar = (nomes) => (nomes.length ? nomes.map((n) => nomeNaLista(n, todos)).join(', ') : '—');
  return {
    titulo: `Escala da semana ${semana + 1}`, loja: nomeDaLoja, periodo: `${periodo.inicio} a ${periodo.fimCompleto}`, parte: null,
    colunas: dias.map((d) => ({ dia: d.curto.toUpperCase(), data: d.data, feriado: d.feriado })),
    linhas: modelo.pessoas.map((p, i) => ({
      nome: p.nome, funcao: dias[0].linhas[i].funcao, noturno: p.linhaNoturna && `Hora noturna: ${p.linhaNoturna}`,
      celulas: dias.map((d) => {
        const l = d.linhas[i];
        return l.tipo === 'trabalho' ? (l.almoco ? [l.horario, l.almoco] : [l.horario]) : [ROTULOS[l.tipo]];
      }),
    })),
    trabalhando: dias.map((d) => d.trabalhando), abre: dias.map((d) => juntar(d.abre)), fecha: dias.map((d) => juntar(d.fecha)),
    rodape: {
      responsavel: '', vigencia: `Vigência: ${periodo.inicioCompleto} a ${periodo.fimCompleto}`,
      aviso: config.textos.avisoCurto, assinatura: ASSINATURA,
    },
  };
}
