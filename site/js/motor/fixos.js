// Turnos prontos: quem tem jornada com ciclo de folgas e horário fixo não passa pelo gerador.
// Os turnos entram como estão; só a conferência os julga. Puro: sem DOM e sem armazenamento.
import { CONFIG } from '../config.js';
import { diasEntre, somarDias } from './calendario.js';
import { segundaDaSemana, jornadaNaSemana } from './jornadas.js';

// Sempre de 0 a n − 1, também antes do início do ciclo e com rodízio maior que o ciclo.
export function faseDoCiclo(inicioDoCiclo, segunda, rodizio, n) {
  return ((rodizio + diasEntre(inicioDoCiclo, segunda) / 7) % n + n) % n;
}

export function folgasDoCicloNaSemana(entradas, pessoa, semana) {
  const { jornada, rodizio } = jornadaNaSemana(entradas, pessoa, semana);
  if (!jornada.ciclo) return null;
  const { inicioDoCiclo } = entradas.loja;
  const segunda = segundaDaSemana(entradas.opcoes.primeiraSemana, semana) ?? somarDias(inicioDoCiclo, 7 * semana);
  return jornada.ciclo[faseDoCiclo(inicioDoCiclo, segunda, rodizio, jornada.ciclo.length)];
}

export function semanaPronta(entradas, pessoa, semana) {
  const { jornada } = jornadaNaSemana(entradas, pessoa, semana);
  return !!jornada.ciclo && !!jornada.horario;
}

// Almoço: o fechamento da loja, se o turno o atravessa; senão, acima de 6h, o revezamento no meio do turno, na grade.
export function turnoDoHorario(loja, diaSemana, { inicio, fim }, config = CONFIG) {
  const { fechaAlmoco: f, almocoRevezamento: duracao } = loja.almocos[diaSemana];
  const { gradeMin, seguidasMaxMin } = config.limites;
  let intervalo = null;
  if (f && inicio < f.inicio && fim > f.fim) intervalo = { inicio: f.inicio, fim: f.fim };
  else if (fim - inicio > seguidasMaxMin) {
    const antes = Math.floor((fim - inicio - duracao) / 2 / gradeMin) * gradeMin;
    intervalo = { inicio: inicio + antes, fim: inicio + antes + duracao };
  }
  return { inicio, fim, intervalo };
}

// Em ordem de dia e, no mesmo dia, de posição na equipe.
export function turnosProntos(entradas, config = CONFIG) {
  const { loja } = entradas;
  const pessoas = entradas.equipe.filter((p) => !p.foraDaEscala);
  const turnos = [];
  for (let s = 0; s < config.limites.semanas; s++) {
    const prontas = pessoas.filter((p) => semanaPronta(entradas, p, s)).map((p) => ({
      p, folgas: folgasDoCicloNaSemana(entradas, p, s), horario: jornadaNaSemana(entradas, p, s).jornada.horario,
    }));
    for (let wd = 0; wd < 7; wd++) {
      if (!loja.dias[wd].aberto) continue;
      for (const { p, folgas, horario } of prontas) {
        if (folgas.includes(wd)) continue;
        turnos.push({ pessoaId: p.id, dia: 7 * s + wd, ...turnoDoHorario(loja, wd, horario[wd], config), manual: false });
      }
    }
  }
  return turnos;
}
