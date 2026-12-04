import { CONFIG } from '../config.js';
import { dataDoDia } from './calendario.js';

// A semana usa o limite menor se contém a data da virada ou vem depois: domingo dela >= virada.
export function limiteSemanalMin(primeiraSemana, semana, config = CONFIG) {
  const { semanalMin, semanalDepoisMin, viradaDoLimite } = config.limites;
  return dataDoDia(primeiraSemana, semana * 7 + 6) >= viradaDoLimite ? semanalDepoisMin : semanalMin;
}

// Convenção: tempo integral pode 42h e 8h24 por dia, só enquanto a semana vale o limite de 42h.
function convencaoVale(pessoa, opcoes, semana, config) {
  const { tempoIntegralH, semanalMin } = config.limites;
  return opcoes.convencao && pessoa.carga === tempoIntegralH
    && limiteSemanalMin(opcoes.primeiraSemana, semana, config) === semanalMin;
}

export function cargaEfetivaMin(pessoa, opcoes, semana, config = CONFIG) {
  const limite = limiteSemanalMin(opcoes.primeiraSemana, semana, config);
  return convencaoVale(pessoa, opcoes, semana, config) ? config.limites.semanalMin : Math.min(pessoa.carga * 60, limite);
}

export function tetoDiarioMin(pessoa, opcoes, semana, config = CONFIG) {
  const { diarioMin, diarioConvencaoMin } = config.limites;
  return convencaoVale(pessoa, opcoes, semana, config) ? diarioConvencaoMin : diarioMin;
}
