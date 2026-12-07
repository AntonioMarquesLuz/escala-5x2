// Qual jornada vale para uma pessoa em cada semana. Puro: sem DOM e sem armazenamento.
import { dataDoDia } from './calendario.js';

export function segundaDaSemana(primeiraSemana, semana) {
  return primeiraSemana === '' ? null : dataDoDia(primeiraSemana, semana * 7);
}

// Os períodos vêm ordenados por `desde`, com o null primeiro.
export function periodoEm(pessoa, segunda) {
  const { jornadas } = pessoa;
  if (segunda === null) return jornadas[0];
  let achado = jornadas[0];
  for (const p of jornadas) if (p.desde === null || p.desde <= segunda) achado = p;
  return achado;
}

export function jornadaNaSemana(entradas, pessoa, semana) {
  const periodo = periodoEm(pessoa, segundaDaSemana(entradas.opcoes.primeiraSemana, semana));
  const jornada = entradas.jornadas.find((j) => j.id === periodo.jornadaId);
  if (!jornada) throw new Error(`jornada inexistente: ${periodo.jornadaId}`);
  return { jornada, rodizio: periodo.rodizio, desde: periodo.desde };
}
