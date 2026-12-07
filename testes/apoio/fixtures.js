import { CONFIG } from '../../site/js/config.js';
import { gerarEscala } from '../../site/js/motor/gerador/index.js';
import { almocosIguais, assinaturaDasEntradas, dadosVazios } from '../../site/js/dados/formato.js';

// Configuração de referência: primeira coisa ao importar.
CONFIG.noturno = false;
Object.assign(CONFIG.leituras, { prorrogacao: true, descansoFolgaHoras: 24, maxDiasSeguidos: 6, intervaloPelaHoraConvertida: true });

export const COM_NOTURNO = { ...CONFIG, noturno: true, leituras: { ...CONFIG.leituras } };

export function comLeitura(chave, valor) {
  return { ...COM_NOTURNO, leituras: { ...COM_NOTURNO.leituras, [chave]: valor } };
}

const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

const dia = (aberto, abre, fecha, pessoas) => ({ aberto, abre, fecha, pessoas, picos: [] });
const loja = (dias, horarioPorDia) => ({ nome: 'Loja de teste', dias, horarioPorDia, almocoPorDia: false, almocos: almocosIguais(null, 60), inicioDoCiclo: null });

export function lojaTodosOsDias(abre, fecha, pessoas = 1) {
  const a = minutos(abre), f = minutos(fecha);
  return loja(Array.from({ length: 7 }, () => dia(true, a, f <= a ? f + 1440 : f, pessoas)), false);
}

export function lojaDoAtalho(id, pessoas = 1) {
  const { dias } = CONFIG.atalhos.find((a) => a.id === id);
  return loja(dias.map((d) => (d ? dia(true, d[0], d[1], pessoas) : dia(false, 480, 1080, pessoas))), true);
}

// `carga` é só um atalho dos testes (horas inteiras): vira a jornada 'j1' (40 h) ou 'j' + carga.
export function pessoa(id, { carga = 40, ...extras } = {}) {
  return { id, nome: id, funcao: '', jornadas: [{ desde: null, jornadaId: carga === 40 ? 'j1' : 'j' + carga, rodizio: 0 }],
           folgaPreferida: null, naoPode: [], naoTrabalhaNoite: false, foraDaEscala: false, ...extras };
}

// As jornadas que a equipe usa, na ordem em que aparecem: 'j1' é a padrão de 40 h, 'jN' é a de N horas.
export function jornadasDe(equipe) {
  const ids = [...new Set(equipe.flatMap((p) => p.jornadas.map((x) => x.jornadaId)))];
  const sem = { ciclo: null, horario: null, horarioPorDia: false };
  return ids.map((id) => (id === 'j1' ? { id, nome: 'Jornada padrão', tipo: '5x2', semanalH: 40, ...sem }
    : { id, nome: `5x2 (${id.slice(1)}h)`, tipo: '5x2', semanalH: Number(id.slice(1)), ...sem }));
}

// Jornada 5x2 com ciclo de folgas e o mesmo horário fixo nos 7 dias.
export function jornadaDeCiclo(id, ciclo, { inicio = 480, fim = 1020, semanalH = 40 } = {}) {
  return { id, nome: id, tipo: '5x2', semanalH, ciclo, horario: Array.from({ length: 7 }, () => ({ inicio, fim })), horarioPorDia: false };
}

// Jornada 12x36: plantão de 12 h a partir da entrada, dia sim, dia não.
export function jornada12x36(id, { entrada = 420, indenizado = false } = {}) {
  return { id, nome: id, tipo: '12x36', entrada, indenizado };
}

export function entradas(loja, equipe, opcoes = {}) {
  return { loja, equipe, opcoes: { primeiraSemana: '2026-12-14', domingoComercio: true, convencao: false, ...opcoes },
           jornadas: jornadasDe(equipe) };
}

export function turno(pessoaId, dia, inicio, fim, almoco = null) {
  const i = minutos(inicio);
  let f = minutos(fim);
  if (f <= i) f += 1440;
  let intervalo = null;
  if (almoco) {
    let a = minutos(almoco[0]);
    if (a < i) a += 1440;
    let b = minutos(almoco[1]);
    if (b <= a) b += 1440;
    intervalo = { inicio: a, fim: b };
  }
  return { pessoaId, dia, inicio: i, fim: f, intervalo, manual: false };
}

// 'A' abre, 'F' fecha, '-' sem turno; de segunda a domingo
const PAPEIS = { OP: '-AAAAA-', CL: 'FF--FFF', FG: 'A-FF--A' };
const RODIZIO = { p1: ['OP', 'FG', 'CL', 'OP'], p2: ['CL', 'OP', 'FG', 'CL'], p3: ['FG', 'CL', 'OP', 'FG'] };
// A: da abertura até 9h depois, almoço da 5ª à 6ª hora.  F: das 9h antes do fechamento até o fechamento, almoço da 4ª hora.
// Exceção: nas semanas 1, 2 e 3, a terça de quem está no papel OP começa 1h depois (o turno inteiro desliza 1h),
// porque do fechamento de domingo à abertura de terça são 34h, e a folga de segunda pede 35h.
export function escalaFeitaAMao(abre, fecha) {
  const e = entradas(lojaTodosOsDias(abre, fecha), [pessoa('p1'), pessoa('p2'), pessoa('p3')]);
  const { abre: a, fecha: f } = e.loja.dias[0];
  const deNoveHoras = (pessoaId, dia, inicio, almocoDepois) =>
    ({ pessoaId, dia, inicio, fim: inicio + 540, intervalo: { inicio: inicio + almocoDepois, fim: inicio + almocoDepois + 60 }, manual: false });
  const turnos = [];
  for (let dia = 0; dia < 28; dia++) {
    const semana = Math.floor(dia / 7);
    for (const p of e.equipe) {
      const papel = RODIZIO[p.id][semana], letra = PAPEIS[papel][dia % 7];
      const atrasa = papel === 'OP' && dia % 7 === 1 && semana >= 1 ? 60 : 0;
      if (letra === 'A') turnos.push(deNoveHoras(p.id, dia, a + atrasa, 300));
      if (letra === 'F') turnos.push(deNoveHoras(p.id, dia, f - 540, 180));
    }
  }
  return { entradas: e, turnos };
}

export function dadosComEscala() {
  const d = dadosVazios();
  d.loja = lojaDoAtalho('loja');
  d.equipe = [pessoa('p1'), pessoa('p2')];
  d.opcoes.primeiraSemana = '2026-12-14';
  d.jornadas = jornadasDe(d.equipe);
  d.escala = { entradas: assinaturaDasEntradas(d), turnos: gerarEscala(d) };
  return d;
}

export const memoria = () => { const m = new Map(); return {
  getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
