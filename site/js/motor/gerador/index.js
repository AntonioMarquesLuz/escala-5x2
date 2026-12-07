// Gerador da escala: semana a semana, primeiro quem trabalha em cada dia (dias.js), depois o
// horário de cada turno (turnos.js), sempre pelas regras de valida.js. Sem sorteio e sem data de hoje.
// Os turnos prontos (motor/fixos.js) entram antes, como estão, e descontam do pedido de cada dia.
import { CONFIG } from '../../config.js';
import { medirTurno } from '../tempo.js';
import { turnosProntos, semanaPronta } from '../fixos.js';
import { novoContexto, registrar } from './valida.js';
import { planejarSemana } from './dias.js';
import { escalarDia } from './turnos.js';
import { melhorar } from './melhoria.js';

export function gerarEscala(entradas, config = CONFIG) {
  const ctx = novoContexto(entradas, config);
  const { pessoas } = ctx;
  if (pessoas.length === 0) return [];
  const prontos = turnosProntos(entradas, config);
  const posicao = new Map(pessoas.map((p, i) => [p.id, i]));
  for (const { dia, inicio, fim, intervalo } of prontos) {
    const trechos = intervalo ? [[inicio, intervalo.inicio], [intervalo.fim, fim]] : [[inicio, fim]];
    for (const [x, y] of trechos) for (let m = dia * 1440 + x; m < dia * 1440 + y; m++) ctx.presenca[m]++;
  }
  ctx.dias.forEach((dd, d) => {
    if (!dd.aberto) return;
    for (let m = d * 1440 + dd.abre; m < d * 1440 + dd.fecha; m++) ctx.cobertoPronto[d] += Math.min(ctx.demanda[m], ctx.presenca[m]);
  });
  for (let s = 0; s < config.limites.semanas; s++) {
    for (const { pessoaId, dia, inicio, fim, intervalo } of prontos) {
      if (Math.floor(dia / 7) !== s) continue;
      const i = posicao.get(pessoaId), turno = { inicio, fim, intervalo };
      registrar(ctx, i, dia, turno, medirTurno(turno, config).setimos);
      ctx.turnos.push({ i, dia, ...turno });
    }
    const ordem = pessoas.map((_, k) => (k + s) % pessoas.length)   // a ordem gira uma posição por semana
      .filter((i) => !semanaPronta(entradas, pessoas[i], s));
    const plano = planejarSemana(ctx, s, ordem);
    for (let d = 7 * s; d < 7 * s + 7; d++) escalarDia(ctx, d, ordem.filter((i) => plano[i].has(d)), plano);
  }
  const turnos = ctx.turnos
    .sort((x, y) => x.dia - y.dia || x.i - y.i)
    .map(({ i, dia, inicio, fim, intervalo }) => ({ pessoaId: pessoas[i].id, dia, inicio, fim, intervalo, manual: false }));
  return melhorar(entradas, turnos, config);
}
