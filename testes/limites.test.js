import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limiteSemanalMin, cargaEfetivaMin, tetoDiarioMin } from '../site/js/motor/limites.js';
import { entradas, jornada12x36, lojaTodosOsDias, pessoa } from './apoio/fixtures.js';

const ent = (semanalH, opcoes) => ({ opcoes, jornadas: [{ id: 'j1', nome: 'x', tipo: '5x2', semanalH }] });
const p = pessoa('p1');
const com = { primeiraSemana: '2026-12-14', domingoComercio: true, convencao: true };
const sem = { ...com, convencao: false }, depois = { ...com, primeiraSemana: '2027-12-13' };
test('a semana que contém 16/12/2027 já usa 40h', () => {
  assert.equal(limiteSemanalMin('2027-11-22', 2), 2520);   // 06 a 12/12/2027
  assert.equal(limiteSemanalMin('2027-11-22', 3), 2400);   // 13 a 19/12/2027
});
test('carga efetiva', () => {
  assert.equal(cargaEfetivaMin(p, ent(40, com), 0), 2520);
  assert.equal(cargaEfetivaMin(p, ent(40, sem), 0), 2400);
  assert.equal(cargaEfetivaMin(p, ent(40, depois), 0), 2400);
  assert.equal(cargaEfetivaMin(p, ent(30, com), 0), 1800);
  assert.equal(cargaEfetivaMin(p, ent(37.5, sem), 0), 2250);
});
test('carga efetiva acima de 40 h: 42 h só com convenção e antes da virada', () => {
  assert.equal(cargaEfetivaMin(p, ent(42, sem), 0), 2400);
  assert.equal(cargaEfetivaMin(p, ent(42, com), 0), 2520);
  assert.equal(cargaEfetivaMin(p, ent(42, depois), 0), 2400);
  assert.equal(cargaEfetivaMin(p, ent(41, com), 0), 2460);
});
test('teto do dia: 8h24 só para 40 h ou mais, com convenção, em semana de 42h', () => {
  for (const h of [40, 41, 42]) assert.equal(tetoDiarioMin(p, ent(h, com), 0), 504, String(h));
  for (const e of [ent(39, com), ent(40, sem), ent(40, depois)]) assert.equal(tetoDiarioMin(p, e, 0), 480);
});
test('os limites leem a configuração recebida, não a importada', () => {
  const outra = { limites: { semanalMin: 2000, semanalDepoisMin: 1900, viradaDoLimite: '2026-12-21', diarioMin: 400,
    diarioConvencaoMin: 450, tempoIntegralH: 40, folgasNaSemana: 2 } };
  assert.equal(limiteSemanalMin('2026-12-14', 0, outra), 2000);
  assert.equal(limiteSemanalMin('2026-12-14', 1, outra), 1900);
  assert.equal(tetoDiarioMin(p, ent(40, com), 0, outra), 450);
  assert.equal(cargaEfetivaMin(p, ent(30, com), 0, outra), 1800);
});
test('troca no meio do período: cada semana com a sua jornada', () => {
  const q = pessoa('p1', { jornadas: [{ desde: null, jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j2', rodizio: 0 }] });
  const e = { opcoes: sem, jornadas: [{ id: 'j1', nome: 'a', tipo: '5x2', semanalH: 40 }, { id: 'j2', nome: 'b', tipo: '5x2', semanalH: 20 }] };
  assert.deepEqual([0, 1, 2, 3].map((s) => cargaEfetivaMin(q, e, s)), [2400, 2400, 1200, 1200]);
});

test('12x36: carga 0 e teto do dia de um plantão (ninguém os lê, só não podem ser NaN)', () => {
  const e = entradas(lojaTodosOsDias('07:00', '19:00'), [pessoa('p1'), pessoa('p2'), pessoa('p3')]);
  e.jornadas.push(jornada12x36('j9'));
  e.loja.inicioDoCiclo = '2026-12-14';
  const [p1] = e.equipe;
  p1.jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 0 }];
  assert.equal(cargaEfetivaMin(p1, e, 0), 0);
  assert.equal(tetoDiarioMin(p1, e, 0), 720);
});
