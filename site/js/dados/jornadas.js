// Regras e edição das jornadas. Puro: só mexe no que recebe.
import { CONFIG } from '../config.js';
import { ehSegunda, somarDias } from '../motor/calendario.js';
import { formatarMinutos as h } from '../motor/tempo.js';

const ddmmaaaa = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const numeroDe = (id) => Number(id.slice(1));

export const jornadaPadrao = (config = CONFIG) =>
  ({ id: 'j1', nome: 'Jornada padrão', tipo: '5x2', semanalH: config.limites.tempoIntegralH });

export function novaJornada(jornadas, config = CONFIG) {
  const maior = jornadas.reduce((m, j) => Math.max(m, numeroDe(j.id)), 0);
  return { id: `j${maior + 1}`, nome: `Jornada ${jornadas.length + 1}`, tipo: '5x2', semanalH: config.limites.tempoIntegralH };
}

export function duplicarJornada(jornadas, id) {
  const origem = jornadas.find((j) => j.id === id);
  return { ...origem, id: novaJornada(jornadas).id, nome: `${origem.nome} (cópia)`.slice(0, 60) };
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
  if (typeof j.semanalH !== 'number' || !meiaHoraEntre(j.semanalH, config)) erros.push('semanal-fora');
  return erros;
}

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

export function trocarJornada(pessoa, desde, jornadaId) {
  if (!ehSegunda(desde)) return 'troca-fora-da-segunda';
  const existente = pessoa.jornadas.find((p) => p.desde === desde);
  if (existente) existente.jornadaId = jornadaId;
  else {
    pessoa.jornadas.push({ desde, jornadaId, rodizio: 0 });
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
  return [
    `Máximo de ${h(j.semanalH * 60)} por semana: a escala pode dar menos para cobrir a loja, nunca mais`,
    `Limite da lei: ${h(l.semanalMin)} por semana até ${ddmmaaaa(somarDias(l.viradaDoLimite, -1))}; ${h(l.semanalDepoisMin)} a partir de ${ddmmaaaa(l.viradaDoLimite)}`,
    `Até ${h(l.diarioMin)} por dia; ${h(l.diarioConvencaoMin)} com a opção da convenção coletiva, em jornada de ${l.tempoIntegralH}h ou mais`,
    `${l.folgasNaSemana} folgas por semana, no mínimo`,
    `${h(l.descansoMin)} de descanso entre um dia de trabalho e o seguinte`,
  ];
}
