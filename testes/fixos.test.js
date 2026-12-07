import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entradas, pessoa, lojaTodosOsDias, lojaDoAtalho, jornadaDeCiclo, jornada12x36 } from './apoio/fixtures.js';
import { faseDoCiclo, folgasDoCicloNaSemana, semanaPronta, turnoDoHorario, turnoDoPlantao, turnosProntos } from '../site/js/motor/fixos.js';

// Três pessoas; quem está em `rodizios` (id → rodízio) fica na jornada de ciclo 'j9'.
function comCiclo(loja, ciclo, rodizios, opcoesDaJornada) {
  const e = entradas(loja, [pessoa('p1'), pessoa('p2'), pessoa('p3')]);
  e.jornadas.push(jornadaDeCiclo('j9', ciclo, opcoesDaJornada));
  e.loja.inicioDoCiclo = '2026-12-14';
  for (const p of e.equipe) if (p.id in rodizios) p.jornadas = [{ desde: null, jornadaId: 'j9', rodizio: rodizios[p.id] }];
  return e;
}
const dias = (turnos, id) => turnos.filter((t) => t.pessoaId === id).map((t) => t.dia);

test('fase do ciclo: semanas desde o início, também para trás, rodízio módulo N', () => {
  assert.equal(faseDoCiclo('2026-12-14', '2026-12-14', 0, 3), 0);
  assert.equal(faseDoCiclo('2026-12-14', '2026-12-28', 0, 3), 2);
  assert.equal(faseDoCiclo('2026-12-14', '2027-01-04', 1, 3), 1);
  assert.equal(faseDoCiclo('2026-12-14', '2026-12-07', 0, 3), 2);
  assert.equal(faseDoCiclo('2026-12-14', '2026-12-14', 4, 3), 1);
  assert.equal(faseDoCiclo('2026-12-14', '2027-02-01', 5, 1), 0);
});

test('folgas do ciclo em cada semana, por rodízio', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), [[5, 6], [2, 6]], { p1: 0, p2: 1 });
  const [p1, p2, p3] = e.equipe;
  const semanas = (p) => [0, 1, 2, 3].map((s) => folgasDoCicloNaSemana(e, p, s));
  assert.deepEqual(semanas(p1), [[5, 6], [2, 6], [5, 6], [2, 6]]);
  assert.deepEqual(semanas(p2), [[2, 6], [5, 6], [2, 6], [5, 6]]);
  assert.deepEqual(semanas(p3), [null, null, null, null]);
  e.loja.inicioDoCiclo = '2026-12-21';
  assert.deepEqual(folgasDoCicloNaSemana(e, p1, 0), [2, 6]);
});

test('turno do horário: almoço da loja daquele dia', () => {
  const L = lojaTodosOsDias('08:00', '18:00');
  assert.deepEqual(turnoDoHorario(L, 0, { inicio: 480, fim: 1020 }), { inicio: 480, fim: 1020, intervalo: { inicio: 720, fim: 780 } });
  assert.deepEqual(turnoDoHorario(L, 0, { inicio: 480, fim: 840 }), { inicio: 480, fim: 840, intervalo: null });
  // 6h30 de relógio: entra com almoço; a conferência julga.
  assert.deepEqual(turnoDoHorario(L, 0, { inicio: 480, fim: 870 }).intervalo, { inicio: 630, fim: 690 });
  L.almocos[1].almocoRevezamento = 90;
  assert.deepEqual(turnoDoHorario(L, 1, { inicio: 480, fim: 1050 }).intervalo, { inicio: 720, fim: 810 });
  L.almocos[2].fechaAlmoco = { inicio: 690, fim: 750 };
  assert.deepEqual(turnoDoHorario(L, 2, { inicio: 480, fim: 1020 }).intervalo, { inicio: 690, fim: 750 });
});

test('turno do horário: almoço fixo vence o da loja; sem ele, igual a antes', () => {
  const L = lojaTodosOsDias('08:00', '18:00');
  L.almocos[0].fechaAlmoco = { inicio: 720, fim: 840 };
  assert.deepEqual(turnoDoHorario(L, 0, { inicio: 480, fim: 1020, almoco: { inicio: 720, fim: 780 } }).intervalo, { inicio: 720, fim: 780 });
  assert.deepEqual(turnoDoHorario(L, 0, { inicio: 480, fim: 1020, almoco: { inicio: 660, fim: 720 } }).intervalo, { inicio: 660, fim: 720 });
  assert.deepEqual(turnoDoHorario(L, 0, { inicio: 480, fim: 1020, almoco: null }), turnoDoHorario(L, 0, { inicio: 480, fim: 1020 }));
});

test('turno do horário: almoço fixo fora do turno é ignorado', () => {
  const L = lojaTodosOsDias('08:00', '18:00');
  for (const almoco of [{ inicio: 420, fim: 480 }, { inicio: 960, fim: 1080 }, { inicio: 780, fim: 720 }]) {
    assert.deepEqual(turnoDoHorario(L, 0, { inicio: 480, fim: 1020, almoco }), turnoDoHorario(L, 0, { inicio: 480, fim: 1020 }));
  }
});

test('turnos prontos: os dias do ciclo, com o horário e o almoço', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), [[5, 6], [2, 6]], { p1: 0, p2: 1 });
  const prontos = turnosProntos(e);
  assert.deepEqual(dias(prontos, 'p1'), [0, 1, 2, 3, 4, 7, 8, 10, 11, 12, 14, 15, 16, 17, 18, 21, 22, 24, 25, 26]);
  assert.deepEqual(dias(prontos, 'p2'), [0, 1, 3, 4, 5, 7, 8, 9, 10, 11, 14, 15, 17, 18, 19, 21, 22, 23, 24, 25]);
  for (const t of prontos.filter((x) => x.pessoaId === 'p1')) {
    assert.deepEqual(t, { pessoaId: 'p1', dia: t.dia, inicio: 480, fim: 1020, intervalo: { inicio: 720, fim: 780 }, manual: false });
  }
  assert.deepEqual(dias(prontos, 'p3'), []);
  const pos = { p1: 0, p2: 1 };
  for (let k = 1; k < prontos.length; k++) {
    const [a, b] = [prontos[k - 1], prontos[k]];
    assert.ok(a.dia < b.dia || (a.dia === b.dia && pos[a.pessoaId] < pos[b.pessoaId]), `ordem em ${k}`);
  }
});

test('dia de trabalho com a loja fechada fica sem turno', () => {
  const e = comCiclo(lojaDoAtalho('loja'), [[0, 1]], { p1: 0 });
  assert.deepEqual(dias(turnosProntos(e), 'p1'), [2, 3, 4, 5, 9, 10, 11, 12, 16, 17, 18, 19, 23, 24, 25, 26]);
});

test('só a partir da troca; ciclo sem horário e quem está fora não têm turno pronto', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), [[5, 6]], {});
  const [p1, p2] = e.equipe;
  p1.jornadas = [{ desde: null, jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j9', rodizio: 0 }];
  assert.deepEqual([0, 1, 2, 3].map((s) => semanaPronta(e, p1, s)), [false, false, true, true]);
  assert.ok(dias(turnosProntos(e), 'p1').every((d) => d >= 14));
  assert.ok(dias(turnosProntos(e), 'p1').length > 0);

  const j9 = e.jornadas.find((j) => j.id === 'j9');
  const horario = j9.horario;
  j9.horario = null;
  assert.deepEqual([0, 1, 2, 3].map((s) => semanaPronta(e, p1, s)), [false, false, false, false]);
  assert.deepEqual(turnosProntos(e), []);

  j9.horario = horario;
  p2.jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 0 }];
  p2.foraDaEscala = true;
  assert.deepEqual(dias(turnosProntos(e), 'p2'), []);
});

// ---- 12x36: p1 no rodízio A, p2 no B, p3 na jornada padrão
function com12x36(loja) {
  const e = entradas(loja, [pessoa('p1'), pessoa('p2'), pessoa('p3')]);
  e.jornadas.push(jornada12x36('j9'));
  e.loja.inicioDoCiclo = '2026-12-14';
  e.equipe[0].jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 0 }];
  e.equipe[1].jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 1 }];
  return e;
}
const PARES = Array.from({ length: 14 }, (_, i) => 2 * i), IMPARES = PARES.map((d) => d + 1);

test('plantão: 12 h da entrada, intervalo de 1 h no meio ou indenizado', () => {
  assert.deepEqual(turnoDoPlantao(jornada12x36('j9')), { inicio: 420, fim: 1140, intervalo: { inicio: 750, fim: 810 } });
  assert.deepEqual(turnoDoPlantao(jornada12x36('j9', { entrada: 1140 })), { inicio: 1140, fim: 1860, intervalo: { inicio: 1470, fim: 1530 } });
  assert.deepEqual(turnoDoPlantao(jornada12x36('j9', { indenizado: true })), { inicio: 420, fim: 1140, intervalo: null });
});

test('dia sim, dia não: A na data do início do ciclo', () => {
  const e = com12x36(lojaTodosOsDias('07:00', '19:00'));
  const [p1] = e.equipe;
  const prontos = turnosProntos(e);
  assert.deepEqual(dias(prontos, 'p1'), PARES);
  assert.deepEqual(dias(prontos, 'p2'), IMPARES);
  assert.deepEqual(dias(prontos, 'p3'), []);
  for (const t of prontos.filter((x) => x.pessoaId === 'p1')) {
    assert.deepEqual(t, { pessoaId: 'p1', dia: t.dia, inicio: 420, fim: 1140, intervalo: { inicio: 750, fim: 810 }, manual: false });
  }
  e.loja.inicioDoCiclo = '2026-12-07';
  assert.deepEqual(dias(turnosProntos(e), 'p1'), IMPARES);
  e.loja.inicioDoCiclo = '2026-12-14';
  p1.jornadas[0].rodizio = 2;   // vindo de um ciclo de 3 semanas: 2 mod 2 = A
  assert.deepEqual(dias(turnosProntos(e), 'p1'), PARES);
  assert.deepEqual([0, 1, 2, 3].map((s) => semanaPronta(e, p1, s)), [true, true, true, true]);
});

test('loja fechada no dia do plantão: sem plantão', () => {
  const e = com12x36(lojaDoAtalho('loja'));
  assert.deepEqual(dias(turnosProntos(e), 'p1'), PARES.filter((d) => d % 7 !== 6));
});
