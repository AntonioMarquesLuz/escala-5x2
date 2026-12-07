import { CONFIG } from '../config.js';
import { dataDoDia } from './calendario.js';
import { jornadaNaSemana } from './jornadas.js';

// A semana usa o limite menor se contém a data da virada ou vem depois: domingo dela >= virada.
export function limiteSemanalMin(primeiraSemana, semana, config = CONFIG) {
  const { semanalMin, semanalDepoisMin, viradaDoLimite } = config.limites;
  return dataDoDia(primeiraSemana, semana * 7 + 6) >= viradaDoLimite ? semanalDepoisMin : semanalMin;
}

// Convenção: jornada de tempo integral ou mais pode 8h24 por dia, só enquanto a semana vale o limite de 42h.
function convencaoVale(semanalH, opcoes, semana, config) {
  const { tempoIntegralH, semanalMin } = config.limites;
  return opcoes.convencao && semanalH >= tempoIntegralH
    && limiteSemanalMin(opcoes.primeiraSemana, semana, config) === semanalMin;
}

const semanalHDe = (pessoa, entradas, semana) => jornadaNaSemana(entradas, pessoa, semana).jornada.semanalH;
// 12x36: ninguém que julga as regras lê a carga nem o teto dessa semana; só não podem ser NaN.
const doze = (pessoa, entradas, semana) => jornadaNaSemana(entradas, pessoa, semana).jornada.tipo === '12x36';

export function tetoDiarioMin(pessoa, entradas, semana, config = CONFIG) {
  const { diarioMin, diarioConvencaoMin, plantaoMin } = config.limites;
  if (doze(pessoa, entradas, semana)) return plantaoMin;
  return convencaoVale(semanalHDe(pessoa, entradas, semana), entradas.opcoes, semana, config) ? diarioConvencaoMin : diarioMin;
}

// A de 40h exatas sobe para 42h com a convenção; nenhuma passa do limite da lei nem dos dias de trabalho × teto do dia.
export function cargaEfetivaMin(pessoa, entradas, semana, config = CONFIG) {
  if (doze(pessoa, entradas, semana)) return 0;
  const { opcoes } = entradas;
  const { tempoIntegralH, semanalMin, folgasNaSemana } = config.limites;
  const semanalH = semanalHDe(pessoa, entradas, semana);
  const base = convencaoVale(semanalH, opcoes, semana, config) && semanalH === tempoIntegralH ? semanalMin : semanalH * 60;
  return Math.min(base, limiteSemanalMin(opcoes.primeiraSemana, semana, config),
    (7 - folgasNaSemana) * tetoDiarioMin(pessoa, entradas, semana, config));
}
