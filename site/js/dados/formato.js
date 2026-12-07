// O que pode ser guardado no aparelho ou lido de uma cópia: a única definição (validarDados),
// a conversão entre versões do formato e a comparação que acusa escala desatualizada.
import { CONFIG } from '../config.js';
import { isoDe } from '../motor/calendario.js';

export const FORMATO = 2;

/** O mesmo almoço nos 7 dias, em objetos independentes. */
export const almocosIguais = (fechaAlmoco, almocoRevezamento) =>
  Array.from({ length: 7 }, () => ({ fechaAlmoco: structuredClone(fechaAlmoco), almocoRevezamento }));

// { [formato antigo]: (dados) => dados no formato seguinte }
export const CONVERSORES = {
  1: (dados) => {
    const { fechaAlmoco, almocoRevezamento, ...loja } = dados.loja;
    return { ...dados, loja: { ...loja, almocoPorDia: false, almocos: almocosIguais(fechaAlmoco, almocoRevezamento) } };
  },
};

const INVALIDO = Object.freeze({ ok: false, erro: 'invalido' });

export function dadosVazios() {
  return {
    formato: FORMATO, rev: 0,
    loja: {
      nome: '',
      dias: Array.from({ length: 7 }, () => ({ aberto: false, abre: 480, fecha: 1080, pessoas: 1, picos: [] })),
      horarioPorDia: false, almocoPorDia: false, almocos: almocosIguais(null, 60),
    },
    equipe: [],
    opcoes: { primeiraSemana: '', domingoComercio: true, convencao: false },
    escala: null, equipeAlteradaEm: null, copiaSalvaEm: null,
  };
}

const ehObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
  && [Object.prototype, null].includes(Object.getPrototypeOf(x));

export function converter(obj, { formatoAtual = FORMATO, conversores = CONVERSORES } = {}) {
  if (!ehObjeto(obj) || !Number.isInteger(obj.formato) || obj.formato < 1) return INVALIDO;
  if (obj.formato > formatoAtual) return { ok: false, erro: 'formato-novo' };
  let dados;
  try {
    // a escala em dia no formato antigo continua em dia
    const emDia = ehObjeto(obj.escala) && typeof ASSINATURAS[obj.formato] === 'function' && obj.escala.entradas === ASSINATURAS[obj.formato](obj);
    dados = structuredClone(obj);
    for (let f = obj.formato; f < formatoAtual; f++) {
      if (typeof conversores[f] !== 'function') return INVALIDO;
      dados = conversores[f](dados);
      if (!ehObjeto(dados)) return INVALIDO;
    }
    if (emDia && formatoAtual === FORMATO) dados.escala.entradas = assinaturaDasEntradas(dados);
  } catch { return INVALIDO; }
  return { ok: true, dados: { ...dados, formato: formatoAtual } };
}

// ---- validarDados: confere a estrutura (não as regras da loja que a tela mostra como erro)
class Recusa extends Error {}
const falha = () => { throw new Recusa(); };
const inteiro = (x, min, max) => (Number.isInteger(x) && x >= min && x <= max ? x + 0 : falha());   // + 0 troca -0 por 0
const booleano = (x) => (typeof x === 'boolean' ? x : falha());
const lista = (x, min, max) => (Array.isArray(x) && x.length >= min && x.length <= max ? Array.from(x) : falha());   // buraco vira undefined e o item o recusa
const objeto = (x) => (ehObjeto(x) ? x : falha());
const CONTROLE = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;

function limpar(texto, max) {
  if (typeof texto !== 'string') falha();
  const aparado = texto.replace(CONTROLE, ' ').trim();
  return Array.from(aparado).slice(0, max).join('').trim();
}
function instante(x) {
  if (x === null) return null;
  if (typeof x !== 'string') falha();
  try { if (new Date(x).toISOString() === x) return x; } catch { /* data impossível */ }
  return falha();
}
function segunda(x) {
  if (x === '') return '';
  const m = typeof x === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(x);
  if (!m) falha();
  const data = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isoDe(data) === x && data.getDay() === 1 ? x : falha();
}

// equipeMax, cargaMinH e cargaMaxH vêm da configuração, mas valem como limite do que já foi guardado:
// só podem alargar. Estreitar um deles torna ilegível toda equipe guardada que o ultrapassa e exige um conversor.
function lojaValida(l, lim) {
  l = objeto(l);
  return {
    nome: limpar(l.nome, 60),
    dias: lista(l.dias, 7, 7).map((d) => { d = objeto(d); return {
      aberto: booleano(d.aberto), abre: inteiro(d.abre, 0, 1439), fecha: inteiro(d.fecha, 0, 2880),
      pessoas: inteiro(d.pessoas, 1, lim.equipeMax),
      picos: lista(d.picos, 0, Infinity).map((p) => { p = objeto(p); return {
        inicio: inteiro(p.inicio, 0, 2880), fim: inteiro(p.fim, 0, 2880), pessoas: inteiro(p.pessoas, 1, lim.equipeMax) }; }),
    }; }),
    horarioPorDia: booleano(l.horarioPorDia), almocoPorDia: booleano(l.almocoPorDia),
    almocos: lista(l.almocos, 7, 7).map((a) => { a = objeto(a); const fa = a.fechaAlmoco; return {
      fechaAlmoco: fa === null ? null : { inicio: inteiro(objeto(fa).inicio, 0, 1440), fim: inteiro(fa.fim, 0, 1440) },
      almocoRevezamento: [60, 90, 120].includes(a.almocoRevezamento) ? a.almocoRevezamento : falha(),
    }; }),
  };
}

function pessoaValida(p, lim) {
  p = objeto(p);
  return {
    id: typeof p.id === 'string' && /^p\d{1,6}$/.test(p.id) ? p.id : falha(),
    nome: limpar(p.nome, 60), funcao: limpar(p.funcao, 40),
    carga: inteiro(p.carga, lim.cargaMinH, lim.cargaMaxH),
    folgaPreferida: p.folgaPreferida === null ? null : inteiro(p.folgaPreferida, 0, 6),
    naoPode: [...new Set(lista(p.naoPode, 0, Infinity).map((x) => inteiro(x, 0, 6)))].sort((a, b) => a - b),
    naoTrabalhaNoite: booleano(p.naoTrabalhaNoite), foraDaEscala: booleano(p.foraDaEscala),
  };
}

function escalaValida(e, ids) {
  if (e === null) return null;
  e = objeto(e);
  if (typeof e.entradas !== 'string') falha();
  const vistos = new Set();
  const turnos = lista(e.turnos, 0, Infinity).map((t) => {
    t = objeto(t);
    const dia = inteiro(t.dia, 0, 27), inicio = inteiro(t.inicio, 0, 1439), fim = inteiro(t.fim, inicio + 1, 2880);
    if (typeof t.pessoaId !== 'string' || !ids.has(t.pessoaId) || vistos.has(t.pessoaId + '/' + dia)) falha();
    vistos.add(t.pessoaId + '/' + dia);
    let intervalo = null;
    if (t.intervalo !== null) {
      const i = objeto(t.intervalo);
      const a = inteiro(i.inicio, inicio + 1, fim - 2), b = inteiro(i.fim, a + 1, fim - 1);
      intervalo = { inicio: a, fim: b };
    }
    return { pessoaId: t.pessoaId, dia, inicio, fim, intervalo, manual: booleano(t.manual) };
  });
  return e.ajustada === true ? { entradas: e.entradas, turnos, ajustada: true } : { entradas: e.entradas, turnos };
}

export function validarDados(obj, config = CONFIG) {
  try {
    const lim = config.limites;
    const o = objeto(obj);
    if (o.formato !== FORMATO) falha();
    const equipe = lista(o.equipe, 0, lim.equipeMax).map((p) => pessoaValida(p, lim));
    const ids = new Set(equipe.map((p) => p.id));
    if (ids.size !== equipe.length) falha();
    const op = objeto(o.opcoes);
    const opcoes = { primeiraSemana: segunda(op.primeiraSemana), domingoComercio: booleano(op.domingoComercio), convencao: booleano(op.convencao) };
    const escala = escalaValida(o.escala, ids);
    if (escala && opcoes.primeiraSemana === '') falha();
    return { ok: true, dados: {
      formato: FORMATO, rev: inteiro(o.rev, 0, Number.MAX_SAFE_INTEGER),
      loja: lojaValida(o.loja, lim), equipe, opcoes, escala,
      equipeAlteradaEm: instante(o.equipeAlteradaEm), copiaSalvaEm: instante(o.copiaSalvaEm),
    } };
  } catch (e) {
    if (e instanceof Recusa) return INVALIDO;
    throw e;
  }
}

// ---- escala desatualizada: só o que o gerador lê, em ordem fixa
function assinaturaFormato1(dados) {
  const { loja, equipe, opcoes } = dados;
  return JSON.stringify([
    loja.dias.map((d) => [d.aberto, d.abre, d.fecha, d.pessoas, d.picos.map((p) => [p.inicio, p.fim, p.pessoas])]),
    loja.fechaAlmoco && [loja.fechaAlmoco.inicio, loja.fechaAlmoco.fim],
    loja.almocoRevezamento,
    equipe.map((p) => [p.id, p.carga, p.folgaPreferida, [...p.naoPode].sort((a, b) => a - b), p.naoTrabalhaNoite, p.foraDaEscala]),
    opcoes.domingoComercio, opcoes.convencao, opcoes.primeiraSemana,
  ]);
}
const ASSINATURAS = { 1: assinaturaFormato1 };

export function assinaturaDasEntradas(dados) {
  const { loja, equipe, opcoes } = dados;
  return JSON.stringify([
    loja.dias.map((d) => [d.aberto, d.abre, d.fecha, d.pessoas, d.picos.map((p) => [p.inicio, p.fim, p.pessoas])]),
    loja.almocos.map((a) => [a.fechaAlmoco && [a.fechaAlmoco.inicio, a.fechaAlmoco.fim], a.almocoRevezamento]),
    equipe.map((p) => [p.id, p.carga, p.folgaPreferida, [...p.naoPode].sort((a, b) => a - b), p.naoTrabalhaNoite, p.foraDaEscala]),
    opcoes.domingoComercio, opcoes.convencao, opcoes.primeiraSemana,
  ]);
}

export function escalaDesatualizada(dados) {
  return dados.escala !== null && dados.escala.entradas !== assinaturaDasEntradas(dados);
}
