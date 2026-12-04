// Gerador da escala: semana a semana, primeiro quem trabalha em cada dia (dias.js), depois o
// horário de cada turno (turnos.js), sempre pelas regras de valida.js. Sem sorteio e sem data de hoje.
import { CONFIG } from '../../config.js';
import { novoContexto } from './valida.js';
import { planejarSemana } from './dias.js';
import { escalarDia } from './turnos.js';
import { melhorar } from './melhoria.js';

export function gerarEscala(entradas, config = CONFIG) {
  const ctx = novoContexto(entradas, config);
  const { pessoas } = ctx;
  if (pessoas.length === 0) return [];
  for (let s = 0; s < config.limites.semanas; s++) {
    const ordem = pessoas.map((_, k) => (k + s) % pessoas.length);   // a ordem gira uma posição por semana
    const plano = planejarSemana(ctx, s, ordem);
    for (let d = 7 * s; d < 7 * s + 7; d++) escalarDia(ctx, d, ordem.filter((i) => plano[i].has(d)), plano);
  }
  const turnos = ctx.turnos
    .sort((x, y) => x.dia - y.dia || x.i - y.i)
    .map(({ i, dia, inicio, fim, intervalo }) => ({ pessoaId: pessoas[i].id, dia, inicio, fim, intervalo, manual: false }));
  return melhorar(entradas, turnos, config);
}
