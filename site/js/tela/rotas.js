// As rotas e o lugar onde a pessoa volta ao abrir de novo. Puro: sem DOM.
import { CONFIG } from '../config.js';

// '#/teste-impressao' é temporário; sai na Tarefa 20
export const ROTAS = ['#/', '#/simular', '#/loja', '#/equipe', '#/escala', '#/teste-impressao'];
export const DO_MODO_COMPLETO = ['#/loja', '#/equipe', '#/escala'];

const inteiroEntre = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;

/** `guardada` vem do aparelho e pode ter qualquer forma. */
export function lugarInicial(hash, guardada, config = CONFIG) {
  const g = guardada !== null && typeof guardada === 'object' ? guardada : {};
  return {
    rota: ROTAS.includes(hash) ? hash : ROTAS.includes(g.rota) ? g.rota : '#/',
    semana: inteiroEntre(g.semana, config.limites.semanas - 1) ? g.semana : 0,
    dia: inteiroEntre(g.dia, 6) ? g.dia : 0,
  };
}
