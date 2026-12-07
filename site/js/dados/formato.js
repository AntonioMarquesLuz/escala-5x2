// O que pode ser guardado no aparelho ou lido de uma cópia: a única definição (validarDados),
// a conversão entre versões do formato e a comparação que acusa escala desatualizada.
import { CONFIG } from '../config.js';
import { isoDe } from '../motor/calendario.js';
import { jornadaPadrao, usaInicioDoCiclo } from './jornadas.js';

export const FORMATO = 6;

/** O mesmo almoço nos 7 dias, em objetos independentes. */
export const almocosIguais = (fechaAlmoco, almocoRevezamento) =>
  Array.from({ length: 7 }, () => ({ fechaAlmoco: structuredClone(fechaAlmoco), almocoRevezamento }));

// { [formato antigo]: (dados) => dados no formato seguinte }
export const CONVERSORES = {
  1: (dados) => {
    const { fechaAlmoco, almocoRevezamento, ...loja } = dados.loja;
    return { ...dados, loja: { ...loja, almocoPorDia: false, almocos: almocosIguais(fechaAlmoco, almocoRevezamento) } };
  },
  // Uma jornada 5x2 por carga da equipe: a de 40 h (a padrão) primeiro, as outras em ordem crescente.
  // Conversor congelado: 40 e a jornada padrão são literais para não depender da CONFIG de hoje.
  2: (dados) => {
    const padrao = { id: 'j1', nome: 'Jornada padrão', tipo: '5x2', semanalH: 40 };
    const cargas = [...new Set(dados.equipe.map((p) => p.carga))]
      .sort((a, b) => (b === 40) - (a === 40) || a - b);
    const jornadas = cargas.length === 0 ? [padrao] : cargas.map((h, i) => (h === 40
      ? { ...padrao, id: `j${i + 1}` } : { id: `j${i + 1}`, nome: `5x2 (${h}h)`, tipo: '5x2', semanalH: h }));
    const idDa = new Map(cargas.map((h, i) => [h, `j${i + 1}`]));
    const equipe = dados.equipe.map(({ carga, ...p }) => ({ ...p, jornadas: [{ desde: null, jornadaId: idDa.get(carga), rodizio: 0 }] }));
    return { ...dados, equipe, jornadas };
  },
  // Jornada 5x2 ganha ciclo, horário e "cada dia separado"; a loja ganha o início do ciclo. A escala em dia é reassinada por converter.
  3: (d) => ({ ...d, loja: { ...d.loja, inicioDoCiclo: null },
    jornadas: d.jornadas.map((j) => ({ ...j, ciclo: null, horario: null, horarioPorDia: false })) }),
  // O formato 5 só acrescenta a jornada 12x36: nada a converter.
  4: (d) => d,
  // O formato 6 só acrescenta o almoço fixo (opcional) ao horário fixo: nada a converter.
  5: (d) => d,
};

const INVALIDO = Object.freeze({ ok: false, erro: 'invalido' });

export function dadosVazios() {
  return {
    formato: FORMATO, rev: 0,
    loja: {
      nome: '',
      dias: Array.from({ length: 7 }, () => ({ aberto: false, abre: 480, fecha: 1080, pessoas: 1, picos: [] })),
      horarioPorDia: false, almocoPorDia: false, almocos: almocosIguais(null, 60), inicioDoCiclo: null,
    },
    equipe: [], jornadas: [jornadaPadrao()],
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

// equipeMax, cargaMinH, jornadaMaxH, jornadasMax, folgasNaSemana e cicloMaxSemanas vêm da configuração, mas valem como limite do que já foi guardado:
// só podem alargar. Estreitar um deles torna ilegível todo dado guardado que o ultrapassa e exige um conversor.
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
    inicioDoCiclo: l.inicioDoCiclo === null ? null : segunda(l.inicioDoCiclo) || falha(),
  };
}

// ciclo: 1 a cicloMaxSemanas semanas; cada uma com as folgasNaSemana folgas, distintas e em ordem crescente.
function cicloValido(c, lim) {
  if (c === null) return null;
  return lista(c, 1, lim.cicloMaxSemanas).map((semana) => {
    const dias = lista(semana, lim.folgasNaSemana, lim.folgasNaSemana).map((x) => inteiro(x, 0, 6));
    if (dias.some((x, i) => i > 0 && x <= dias[i - 1])) falha();
    return dias;
  });
}
function horarioValido(h) {
  if (h === null) return null;
  return lista(h, 7, 7).map((x) => {
    x = objeto(x);
    const inicio = inteiro(x.inicio, 0, 1439), r = { inicio, fim: inteiro(x.fim, inicio + 1, 2880) };
    if (x.almoco === undefined) return r;
    if (x.almoco === null) return { ...r, almoco: null };
    const a = objeto(x.almoco), ai = inteiro(a.inicio, 0, 2880);
    return { ...r, almoco: { inicio: ai, fim: inteiro(a.fim, ai + 1, 2880) } };
  });
}

function jornadaValida(j, lim) {
  j = objeto(j);
  const id = typeof j.id === 'string' && /^j\d{1,6}$/.test(j.id) ? j.id : falha(), nome = limpar(j.nome, 60);
  if (j.tipo === '12x36') return { id, nome, tipo: j.tipo, entrada: inteiro(j.entrada, 0, 1439), indenizado: booleano(j.indenizado) };
  const h = j.semanalH;
  const ciclo = cicloValido(j.ciclo, lim), horario = horarioValido(j.horario);
  if (horario && !ciclo) falha();
  return {
    id, nome,
    tipo: j.tipo === '5x2' ? j.tipo : falha(),
    semanalH: typeof h === 'number' && Number.isInteger(h * 2) && h >= lim.cargaMinH && h <= lim.jornadaMaxH ? h : falha(),
    ciclo, horario, horarioPorDia: booleano(j.horarioPorDia),
  };
}

// Períodos de jornada: o primeiro sem data; os outros começam numa segunda-feira, em ordem estritamente crescente.
function periodosValidos(lista_, idsDeJornada) {
  const periodos = lista(lista_, 1, Infinity).map((x, i) => {
    x = objeto(x);
    const desde = i === 0 ? (x.desde === null ? null : falha()) : segunda(x.desde) || falha();
    return { desde, jornadaId: idsDeJornada.has(x.jornadaId) ? x.jornadaId : falha(), rodizio: inteiro(x.rodizio, 0, 7) };
  });
  for (let i = 2; i < periodos.length; i++) if (periodos[i].desde <= periodos[i - 1].desde) falha();
  return periodos;
}

function pessoaValida(p, lim, idsDeJornada) {
  p = objeto(p);
  return {
    id: typeof p.id === 'string' && /^p\d{1,6}$/.test(p.id) ? p.id : falha(),
    nome: limpar(p.nome, 60), funcao: limpar(p.funcao, 40),
    jornadas: periodosValidos(p.jornadas, idsDeJornada),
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
    const jornadas = lista(o.jornadas, 1, lim.jornadasMax).map((j) => jornadaValida(j, lim));
    const idsDeJornada = new Set(jornadas.map((j) => j.id));
    if (idsDeJornada.size !== jornadas.length) falha();
    const equipe = lista(o.equipe, 0, lim.equipeMax).map((p) => pessoaValida(p, lim, idsDeJornada));
    const ids = new Set(equipe.map((p) => p.id));
    if (ids.size !== equipe.length) falha();
    const op = objeto(o.opcoes);
    const opcoes = { primeiraSemana: segunda(op.primeiraSemana), domingoComercio: booleano(op.domingoComercio), convencao: booleano(op.convencao) };
    const escala = escalaValida(o.escala, ids);
    if (escala && opcoes.primeiraSemana === '') falha();
    const loja = lojaValida(o.loja, lim);
    if (usaInicioDoCiclo(jornadas) && loja.inicioDoCiclo === null) falha();
    return { ok: true, dados: {
      formato: FORMATO, rev: inteiro(o.rev, 0, Number.MAX_SAFE_INTEGER),
      loja, equipe, jornadas, opcoes, escala,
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
function assinaturaDoFormato2(dados) {
  const { loja, equipe, opcoes } = dados;
  return JSON.stringify([
    loja.dias.map((d) => [d.aberto, d.abre, d.fecha, d.pessoas, d.picos.map((p) => [p.inicio, p.fim, p.pessoas])]),
    loja.almocos.map((a) => [a.fechaAlmoco && [a.fechaAlmoco.inicio, a.fechaAlmoco.fim], a.almocoRevezamento]),
    equipe.map((p) => [p.id, p.carga, p.folgaPreferida, [...p.naoPode].sort((a, b) => a - b), p.naoTrabalhaNoite, p.foraDaEscala]),
    opcoes.domingoComercio, opcoes.convencao, opcoes.primeiraSemana,
  ]);
}
// formatos 4, 5 e 6 têm a mesma assinatura (sem almoço fixo, a de antes): a onda que mudar a assinatura congela a atual como ASSINATURAS[4], [5] e [6]
const ASSINATURAS = { 1: assinaturaFormato1, 2: assinaturaDoFormato2, 3: assinaturaFormato3, 4: assinaturaDasEntradas, 5: assinaturaDasEntradas };

// Congelada: o que a escala em dia do formato 3 assinou.
function assinaturaFormato3(dados) {
  const { loja, equipe, opcoes, jornadas } = dados;
  const usadas = new Set(equipe.flatMap((p) => p.jornadas.map((x) => x.jornadaId)));
  return JSON.stringify([
    loja.dias.map((d) => [d.aberto, d.abre, d.fecha, d.pessoas, d.picos.map((p) => [p.inicio, p.fim, p.pessoas])]),
    loja.almocos.map((a) => [a.fechaAlmoco && [a.fechaAlmoco.inicio, a.fechaAlmoco.fim], a.almocoRevezamento]),
    equipe.map((p) => [p.id, p.jornadas.map((x) => [x.desde, x.jornadaId, x.rodizio]), p.folgaPreferida,
      [...p.naoPode].sort((a, b) => a - b), p.naoTrabalhaNoite, p.foraDaEscala]),
    opcoes.domingoComercio, opcoes.convencao, opcoes.primeiraSemana,
    jornadas.filter((j) => usadas.has(j.id)).map((j) => [j.id, j.tipo, j.semanalH]),
  ]);
}

// O nome da jornada fica fora: renomear não desatualiza. Só entram as jornadas que algum período cita:
// incluir, duplicar ou mexer numa jornada que ninguém usa não muda o que o gerador lê.
export function assinaturaDasEntradas(dados) {
  const { loja, equipe, opcoes, jornadas } = dados;
  const usadas = new Set(equipe.flatMap((p) => p.jornadas.map((x) => x.jornadaId)));
  return JSON.stringify([
    loja.dias.map((d) => [d.aberto, d.abre, d.fecha, d.pessoas, d.picos.map((p) => [p.inicio, p.fim, p.pessoas])]),
    loja.almocos.map((a) => [a.fechaAlmoco && [a.fechaAlmoco.inicio, a.fechaAlmoco.fim], a.almocoRevezamento]),
    equipe.map((p) => [p.id, p.jornadas.map((x) => [x.desde, x.jornadaId, x.rodizio]), p.folgaPreferida,
      [...p.naoPode].sort((a, b) => a - b), p.naoTrabalhaNoite, p.foraDaEscala]),
    opcoes.domingoComercio, opcoes.convencao, opcoes.primeiraSemana,
    jornadas.filter((j) => usadas.has(j.id)).map((j) => (j.tipo === '12x36' ? [j.id, j.tipo, j.entrada, j.indenizado]
      : [j.id, j.tipo, j.semanalH, j.ciclo, j.horario && j.horario.map((h) => (h.almoco ? [h.inicio, h.fim, h.almoco.inicio, h.almoco.fim] : [h.inicio, h.fim]))])),
    // sem ciclo nem 12x36 em uso, a data não muda o que o gerador lê
    jornadas.some((j) => usadas.has(j.id) && (j.ciclo || j.tipo === '12x36')) ? loja.inicioDoCiclo : null,
  ]);
}

export function escalaDesatualizada(dados) {
  return dados.escala !== null && dados.escala.entradas !== assinaturaDasEntradas(dados);
}
