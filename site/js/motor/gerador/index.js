// Gerador da escala: semana a semana, primeiro quem trabalha em cada dia (dias.js), depois o
// horário de cada turno (turnos.js), sempre pelas regras de valida.js. Sem sorteio e sem data de hoje.
import { CONFIG } from '../../config.js';
import { tocaNoite } from '../tempo.js';
import { demandaDoDia } from '../cobertura.js';
import { novoEstado } from './valida.js';
import { planejarSemana } from './dias.js';
import { escalarDia } from './turnos.js';

function diaDeFuncionamento(loja, diaSemana, config) {
  const ds = loja.dias[diaSemana];
  if (!ds.aberto) return { aberto: false };
  const { seguidasMaxMin: seg, turnoMinimoMin } = config.limites;
  const a = loja.fechaAlmoco;
  const fechamento = a && ds.abre <= a.inicio && a.fim <= ds.fecha ? { inicio: a.inicio, fim: a.fim } : null;
  const trechos = demandaDoDia(loja, diaSemana);
  const vao = ds.fecha - ds.abre;
  const trabalhavelMin = vao - (fechamento ? fechamento.fim - fechamento.inicio : 0);
  const prefD = new Int32Array(vao + 1);
  const pedidoPorMinuto = new Int32Array(vao);
  for (const t of trechos) for (let m = t.inicio; m < t.fim; m++) pedidoPorMinuto[m - ds.abre] = t.pessoas;
  for (let k = 0; k < vao; k++) prefD[k + 1] = prefD[k] + pedidoPorMinuto[k];
  return {
    aberto: true, abre: ds.abre, fecha: ds.fecha, fechamento, trechos, prefD,
    temNoite: tocaNoite({ inicio: ds.abre, fim: ds.fecha, intervalo: null }, config),
    pedidoMin: prefD[vao],
    minTrabMin: Math.min(turnoMinimoMin, trabalhavelMin),
    // Maior trabalho que um turno consegue no dia (estimativa para escolher os dias).
    trabalhavelMax: fechamento ? Math.min(trabalhavelMin, 2 * seg)
      : vao <= seg ? vao : Math.max(seg, Math.min(vao - loja.almocoRevezamento, 2 * seg)),
  };
}

export function gerarEscala(entradas, config = CONFIG) {
  const { loja, equipe, opcoes } = entradas;
  const pessoas = equipe.filter((p) => !p.foraDaEscala);
  if (pessoas.length === 0) return [];
  const nDias = config.limites.semanas * 7;
  const porDiaDaSemana = Array.from({ length: 7 }, (_, wd) => diaDeFuncionamento(loja, wd, config));
  const ctx = {
    config, loja, opcoes, pessoas,
    dias: Array.from({ length: nDias }, (_, d) => porDiaDaSemana[d % 7]),
    estados: pessoas.map(() => novoEstado(config)),
    demanda: new Int16Array((nDias + 2) * 1440),
    presenca: new Int16Array((nDias + 2) * 1440),
    turnos: [],
  };
  for (let d = 0; d < nDias; d++) {
    for (const t of ctx.dias[d].trechos ?? []) ctx.demanda.fill(t.pessoas, d * 1440 + t.inicio, d * 1440 + t.fim);
  }
  for (let s = 0; s < config.limites.semanas; s++) {
    const ordem = pessoas.map((_, k) => (k + s) % pessoas.length);   // a ordem gira uma posição por semana
    const plano = planejarSemana(ctx, s, ordem);
    for (let d = 7 * s; d < 7 * s + 7; d++) escalarDia(ctx, d, ordem.filter((i) => plano[i].has(d)), plano);
  }
  return ctx.turnos
    .sort((x, y) => x.dia - y.dia || x.i - y.i)
    .map(({ i, dia, inicio, fim, intervalo }) => ({ pessoaId: pessoas[i].id, dia, inicio, fim, intervalo, manual: false }));
}
