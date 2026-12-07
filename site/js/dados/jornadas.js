// Regras e edição das jornadas. Puro: só mexe no que recebe.
import { CONFIG } from '../config.js';
import { CURTOS, LONGOS, ehSegunda, segundaPadrao, somarDias } from '../motor/calendario.js';
import { faseDoCiclo, trabalhaNoPlantao, turnoDoHorario } from '../motor/fixos.js';
import { formatarMinutos as h, medirTurno } from '../motor/tempo.js';

const ddmmaaaa = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const numeroDe = (id) => Number(id.slice(1));

export const jornadaPadrao = (config = CONFIG) =>
  ({ id: 'j1', nome: 'Jornada padrão', tipo: '5x2', semanalH: config.limites.tempoIntegralH, ciclo: null, horario: null, horarioPorDia: false });

export function novaJornada(jornadas, config = CONFIG) {
  const maior = jornadas.reduce((m, j) => Math.max(m, numeroDe(j.id)), 0);
  return { id: `j${maior + 1}`, nome: `Jornada ${jornadas.length + 1}`, tipo: '5x2', semanalH: config.limites.tempoIntegralH,
    ciclo: null, horario: null, horarioPorDia: false };
}

export function duplicarJornada(jornadas, id) {
  const origem = jornadas.find((j) => j.id === id);
  return { ...structuredClone(origem), id: novaJornada(jornadas).id, nome: `${origem.nome} (cópia)`.slice(0, 60) };
}

const meiaHoraEntre = (n, config) => Number.isFinite(n) && n * 2 === Math.floor(n * 2)
  && n >= config.limites.cargaMinH && n <= config.limites.jornadaMaxH;

export function lerHoras(texto, config = CONFIG) {
  const t = texto.trim();
  if (!/^\d{1,2}(?:[.,]\d{1,2})?$/.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return meiaHoraEntre(n, config) ? n : null;
}

export function validarJornada(j, config = CONFIG) {
  const erros = [];
  if (j.nome.trim() === '') erros.push('nome-vazio');
  if (j.tipo === '12x36') return erros;
  if (typeof j.semanalH !== 'number' || !meiaHoraEntre(j.semanalH, config)) erros.push('semanal-fora');
  if (j.ciclo) {
    if (!cicloCompleto(j.ciclo, config)) erros.push('ciclo-incompleto');
    if (!j.horario) erros.push('ciclo-sem-horario');
    const almoco = j.horario?.map((h) => erroDoAlmocoFixo(h, config)).find(Boolean);
    if (almoco) erros.push(almoco);
  }
  return erros;
}

// ---- ciclo de folgas: cada semana lista os dias de folga (0 = segunda … 6 = domingo), em ordem crescente
/** Erro do almoço fixo de um dia do horário fixo, ou null. */
export function erroDoAlmocoFixo({ inicio, fim, almoco }, config = CONFIG) {
  if (!almoco) return null;
  const { almocoMin, almocoMaxMin } = config.limites, dur = almoco.fim - almoco.inicio;
  if (!(inicio < almoco.inicio && almoco.inicio < almoco.fim && almoco.fim < fim)) return 'almoco-fora';
  return dur < almocoMin ? 'almoco-curto' : dur > almocoMaxMin ? 'almoco-longo' : null;
}
export const horarioPadrao = () => Array.from({ length: 7 }, () => ({ inicio: 480, fim: 1020 }));

export const usaInicioDoCiclo = (jornadas) => jornadas.some((j) => j.ciclo || j.tipo === '12x36');

const gravarInicioDoCiclo = (d, hoje) => {
  if (d.loja.inicioDoCiclo === null) d.loja.inicioDoCiclo = d.opcoes.primeiraSemana || segundaPadrao(hoje);
};

export function comCiclo(d, id, hoje) {
  const j = d.jornadas.find((x) => x.id === id);
  j.ciclo = [[5, 6]]; j.horario = horarioPadrao(); j.horarioPorDia = false;
  gravarInicioDoCiclo(d, hoje);
}

// Troca 5x2 ↔ 12x36: a jornada recomeça com os valores padrão do novo tipo; mesmo tipo, nada muda.
export function mudarTipo(d, id, tipo, hoje, config = CONFIG) {
  const i = d.jornadas.findIndex((x) => x.id === id), { nome } = d.jornadas[i];
  if (d.jornadas[i].tipo === tipo) return;
  if (tipo === '12x36') {
    d.jornadas[i] = { id, nome, tipo, entrada: 420, indenizado: false };
    gravarInicioDoCiclo(d, hoje);
  } else d.jornadas[i] = { id, nome, tipo: '5x2', semanalH: config.limites.tempoIntegralH, ciclo: null, horario: null, horarioPorDia: false };
}

export function semCiclo(d, id) {
  Object.assign(d.jornadas.find((x) => x.id === id), { ciclo: null, horario: null, horarioPorDia: false });
}

export function mudarSemanasDoCiclo(ciclo, n, config = CONFIG) {
  const k = Math.min(config.limites.cicloMaxSemanas, Math.max(1, Math.trunc(n) || 1));
  return Array.from({ length: k }, (_, i) => (ciclo[i] ? [...ciclo[i]] : [5, 6]));
}

export function alternarFolga(ciclo, semana, dia, config = CONFIG) {
  const atual = ciclo[semana];
  let nova;
  if (atual.includes(dia)) nova = atual.filter((x) => x !== dia);
  else if (atual.length >= config.limites.folgasNaSemana) return null;
  else nova = [...atual, dia].sort((a, b) => a - b);
  return ciclo.map((s, i) => (i === semana ? nova : [...s]));
}

export const cicloCompleto = (ciclo, config = CONFIG) => ciclo.every((s) => s.length === config.limites.folgasNaSemana);

export const comDomingo = (ciclo, marcado) => ciclo.map((s) => {
  if (!marcado) return s.filter((x) => x !== 6);
  return s.includes(6) ? [...s] : [...s.slice(0, 1), 6];
});

// Sétimos de trabalho de cada semana do ciclo; [] sem ciclo ou sem horário.
export function horasDoCiclo(j, loja, config = CONFIG) {
  if (!j.ciclo || !j.horario) return [];
  return j.ciclo.map((folgas) => loja.dias.reduce((soma, dia, wd) =>
    (dia.aberto && !folgas.includes(wd) ? soma + medirTurno(turnoDoHorario(loja, wd, j.horario[wd], config), config).setimos : soma), 0));
}

const listaDeDias = (dias, nomes = LONGOS) => dias.map((wd) => nomes[wd]).reduce((t, nome, i, l) => (i === 0 ? nome : `${t}${i === l.length - 1 ? ' e ' : ', '}${nome}`), '');

// Turno que começa no dia wd cabe na loja; a parte depois da meia-noite cabe se o dia seguinte abre à 0h.
const cabeNaLoja = (loja, wd, inicio, fim) => {
  const d = loja.dias[wd], seguinte = loja.dias[(wd + 1) % 7];
  if (!d.aberto || inicio < d.abre) return false;
  if (fim <= d.fecha) return true;
  return d.fecha >= 1440 && seguinte.aberto && seguinte.abre === 0 && fim - 1440 <= seguinte.fecha;
};

export function avisosDoCiclo(j, loja, config = CONFIG) {
  if (j.tipo === '12x36') {
    const { plantaoMin } = config.limites, todos = [0, 1, 2, 3, 4, 5, 6];
    const fechados = todos.filter((wd) => !loja.dias[wd].aberto);
    const fora = todos.filter((wd) => loja.dias[wd].aberto && !cabeNaLoja(loja, wd, j.entrada, j.entrada + plantaoMin));
    return [
      fechados.length > 0 && `o ciclo manda trabalhar em dia em que a loja fecha (${listaDeDias(fechados)}); nesse dia não há plantão`,
      fora.length > 0 && `plantão fora do horário da loja (${listaDeDias(fora)}); o plantão entra como está`,
    ].filter(Boolean);
  }
  if (!j.ciclo || !j.horario) return [];
  const trabalhado = (wd) => j.ciclo.some((folgas) => !folgas.includes(wd));
  const dias = [0, 1, 2, 3, 4, 5, 6].filter(trabalhado);
  const fechados = dias.filter((wd) => !loja.dias[wd].aberto);
  const fora = dias.filter((wd) => loja.dias[wd].aberto && !cabeNaLoja(loja, wd, j.horario[wd].inicio, j.horario[wd].fim));
  return [
    fechados.length > 0 && `o ciclo manda trabalhar em dia em que a loja fecha (${listaDeDias(fechados)}); nesse dia a pessoa fica sem turno`,
    fora.length > 0 && `horário fixo fora do horário da loja (${listaDeDias(fora)}); o turno entra como está`,
  ].filter(Boolean);
}

export const rodizios = (j) => (j.tipo === '12x36' ? 2 : j.ciclo ? j.ciclo.length : 1);

export function pessoasNoRodizio(equipe, jornadaId, n) {
  const contagem = Array(n).fill(0);
  for (const p of equipe) {
    if (p.foraDaEscala) continue;
    const doRodizio = new Set(p.jornadas.filter((x) => x.jornadaId === jornadaId).map((x) => x.rodizio % n));
    for (const r of doRodizio) contagem[r]++;
  }
  return contagem;
}

export function rodizioSugerido(equipe, j, excetoId = null) {
  const contagem = pessoasNoRodizio(equipe.filter((p) => p.id !== excetoId), j.id, rodizios(j));
  return contagem.indexOf(Math.min(...contagem));
}

export const letraDoRodizio = (r) => String.fromCharCode(65 + r);

// Um rótulo por rodízio da jornada: as folgas dele na semana de `segunda`, quantos já estão nele e qual é o sugerido para a pessoa.
export function rotulosDosRodizios(dados, jornadaId, pessoaId, segunda) {
  const j = dados.jornadas.find((x) => x.id === jornadaId), n = rodizios(j);
  const sugerido = rodizioSugerido(dados.equipe, j, pessoaId);
  return pessoasNoRodizio(dados.equipe, jornadaId, n).map((c, r) => {
    const quem = c === 0 ? 'ninguém' : c === 1 ? '1 pessoa' : `${c} pessoas`;
    const de = `na semana de ${segunda.slice(8, 10)}/${segunda.slice(5, 7)}`, marca = r === sugerido ? ' (sugerido)' : '';
    if (j.tipo === '12x36') {
      const entradas = { loja: dados.loja, opcoes: { primeiraSemana: segunda } };
      return `${letraDoRodizio(r)} · ${quem} · plantões ${de}: ${listaDeDias([0, 1, 2, 3, 4, 5, 6].filter((wd) => trabalhaNoPlantao(entradas, r, wd)), CURTOS)}${marca}`;
    }
    const dias = j.ciclo[faseDoCiclo(dados.loja.inicioDoCiclo, segunda, r, n)].map((wd) => CURTOS[wd]).join(' e ');
    return `${letraDoRodizio(r)} · ${quem} · folgas ${de}: ${dias}${marca}`;
  });
}

export const usaFolgaPreferida = (pessoa, jornadas) => pessoa.jornadas.some((per) => {
  const j = jornadas.find((x) => x.id === per.jornadaId);
  return !j?.ciclo && j?.tipo !== '12x36';
});

export const pessoasNaJornada = (equipe, id) =>
  equipe.filter((p) => p.jornadas.some((per) => per.jornadaId === id)).length;

export const podeIncluirJornada = (jornadas, config = CONFIG) => jornadas.length < config.limites.jornadasMax;

export const podeExcluirJornada = (jornadas, equipe, id) =>
  jornadas.length > 1 && pessoasNaJornada(equipe, id) === 0;

export function excluirJornada(d, id) {
  if (!podeExcluirJornada(d.jornadas, d.equipe, id)) return false;
  d.jornadas = d.jornadas.filter((j) => j.id !== id);
  return true;
}

export function trocarJornada(pessoa, desde, jornadaId, rodizio = 0) {
  if (!ehSegunda(desde)) return 'troca-fora-da-segunda';
  const existente = pessoa.jornadas.find((p) => p.desde === desde);
  if (existente) Object.assign(existente, { jornadaId, rodizio });
  else {
    pessoa.jornadas.push({ desde, jornadaId, rodizio });
    pessoa.jornadas.sort((a, b) => (a.desde ?? '').localeCompare(b.desde ?? ''));
  }
  return null;
}

export function removerTroca(pessoa, indice) {
  if (indice >= 1) pessoa.jornadas.splice(indice, 1);
}

export function avisosDaJornada(j, opcoes, config = CONFIG) {
  const { folgasNaSemana, diarioMin, diarioConvencaoMin, semanalMin, semanalDepoisMin, viradaDoLimite, tempoIntegralH } = config.limites;
  const avisos = [], jornadaMin = j.semanalH * 60;
  if (j.tipo === '12x36') return avisos;
  if (!opcoes.convencao && jornadaMin > (7 - folgasNaSemana) * diarioMin) avisos.push(config.textos.semAcordo);
  if (jornadaMin > semanalDepoisMin) {
    avisos.push(`a partir de ${ddmmaaaa(viradaDoLimite)} a lei permite ${h(semanalDepoisMin)} por semana; nessas semanas a escala dá no máximo ${h(semanalDepoisMin)}`);
  }
  if (opcoes.convencao && j.semanalH === tempoIntegralH) {
    avisos.push(`com a convenção coletiva marcada no passo Escala, esta jornada vai a ${h(semanalMin)} por semana (${h(diarioConvencaoMin)} por dia) até ${ddmmaaaa(somarDias(viradaDoLimite, -1))}`);
  }
  return avisos;
}

export function regrasDaJornada(j, config = CONFIG) {
  const l = config.limites;
  if (j.tipo === '12x36') {
    return [
      `Plantão de ${h(l.plantaoMin)} de relógio, dia sim, dia não, nos rodízios A e B`,
      `${h(l.descanso12x36Min)} de descanso entre um plantão e o seguinte`,
      `Intervalo de ${h(l.intervalo12x36Min)} dentro do plantão, salvo se o intervalo for indenizado`,
      `Hora noturna conta nas horas mostradas, não no limite de ${h(l.plantaoMin)}`,
      'Não valem para o 12x36: o limite por dia e por semana, as 2 folgas por semana, o domingo do comércio e o limite de dias seguidos',
    ];
  }
  return [
    `Máximo de ${h(j.semanalH * 60)} por semana: a escala pode dar menos para cobrir a loja, nunca mais`,
    `Limite da lei: ${h(l.semanalMin)} por semana até ${ddmmaaaa(somarDias(l.viradaDoLimite, -1))}; ${h(l.semanalDepoisMin)} a partir de ${ddmmaaaa(l.viradaDoLimite)}`,
    `Até ${h(l.diarioMin)} por dia; ${h(l.diarioConvencaoMin)} com a opção da convenção coletiva, em jornada de ${l.tempoIntegralH}h ou mais`,
    `${l.folgasNaSemana} folgas por semana, no mínimo`,
    `${h(l.descansoMin)} de descanso entre um dia de trabalho e o seguinte`,
  ];
}
