// Turnos prontos: quem tem jornada com ciclo de folgas e horário fixo, ou 12x36, não passa pelo gerador.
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
  return jornada.tipo === '12x36' || (!!jornada.ciclo && !!jornada.horario);
}

// 12x36: o rodízio A (par) trabalha na data do início do ciclo; o B, no dia seguinte.
export function trabalhaNoPlantao(entradas, rodizio, dia) {
  const { inicioDoCiclo } = entradas.loja;
  const segunda = segundaDaSemana(entradas.opcoes.primeiraSemana, 0) ?? inicioDoCiclo;
  return (diasEntre(inicioDoCiclo, segunda) + dia + rodizio) % 2 === 0;
}

// Plantão de plantaoMin a partir da entrada; o intervalo fica no meio, na grade, salvo se indenizado.
export function turnoDoPlantao({ entrada, indenizado }, config = CONFIG) {
  const { plantaoMin, intervalo12x36Min, gradeMin } = config.limites;
  const antes = Math.floor((plantaoMin - intervalo12x36Min) / 2 / gradeMin) * gradeMin;
  return { inicio: entrada, fim: entrada + plantaoMin,
    intervalo: indenizado ? null : { inicio: entrada + antes, fim: entrada + antes + intervalo12x36Min } };
}

// Almoço: o fixo da jornada, se houver; senão o fechamento da loja, se o turno o atravessa; senão, acima de 6h, o revezamento no meio do turno, na grade.
export function turnoDoHorario(loja, diaSemana, { inicio, fim, almoco }, config = CONFIG) {
  const { fechaAlmoco: f, almocoRevezamento: duracao } = loja.almocos[diaSemana];
  const { gradeMin, seguidasMaxMin } = config.limites;
  let intervalo = null;
  if (almoco && inicio < almoco.inicio && almoco.inicio < almoco.fim && almoco.fim < fim) intervalo = { inicio: almoco.inicio, fim: almoco.fim };
  else if (f && inicio < f.inicio && fim > f.fim) intervalo = { inicio: f.inicio, fim: f.fim };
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
      p, folgas: folgasDoCicloNaSemana(entradas, p, s), ...jornadaNaSemana(entradas, p, s),
    }));
    for (let wd = 0; wd < 7; wd++) {
      if (!loja.dias[wd].aberto) continue;
      const dia = 7 * s + wd;
      for (const { p, folgas, jornada, rodizio } of prontas) {
        if (jornada.tipo === '12x36') {
          if (trabalhaNoPlantao(entradas, rodizio, dia)) turnos.push({ pessoaId: p.id, dia, ...turnoDoPlantao(jornada, config), manual: false });
          continue;
        }
        if (folgas.includes(wd)) continue;
        turnos.push({ pessoaId: p.id, dia, ...turnoDoHorario(loja, wd, jornada.horario[wd], config), manual: false });
      }
    }
  }
  return turnos;
}
