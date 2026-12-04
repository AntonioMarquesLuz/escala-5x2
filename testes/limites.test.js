import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limiteSemanalMin, cargaEfetivaMin, tetoDiarioMin } from '../site/js/motor/limites.js';
import { pessoa } from './apoio/fixtures.js';

const integral = pessoa('p1'), parcial = pessoa('p2', { carga: 30 });
const com = { primeiraSemana: '2026-12-14', domingoComercio: true, convencao: true };
const sem = { ...com, convencao: false }, depois = { ...com, primeiraSemana: '2027-12-13' };
test('a semana que contém 16/12/2027 já usa 40h', () => {
  assert.equal(limiteSemanalMin('2027-11-22', 2), 2520);   // 06 a 12/12/2027
  assert.equal(limiteSemanalMin('2027-11-22', 3), 2400);   // 13 a 19/12/2027
});
test('carga efetiva', () => {
  assert.equal(cargaEfetivaMin(integral, com, 0), 2520);
  assert.equal(cargaEfetivaMin(integral, sem, 0), 2400);
  assert.equal(cargaEfetivaMin(parcial, com, 0), 1800);
  assert.equal(cargaEfetivaMin(integral, depois, 0), 2400);
});
test('teto do dia: 8h24 só para tempo integral, com convenção, em semana de 42h', () => {
  assert.equal(tetoDiarioMin(integral, com, 0), 504);
  for (const [p, o] of [[integral, sem], [parcial, com], [integral, depois]]) assert.equal(tetoDiarioMin(p, o, 0), 480);
});
test('os limites leem a configuração recebida, não a importada', () => {
  const outra = { limites: { semanalMin: 2000, semanalDepoisMin: 1900, viradaDoLimite: '2026-12-21', diarioMin: 400,
    diarioConvencaoMin: 450, tempoIntegralH: 40 } };
  assert.equal(limiteSemanalMin('2026-12-14', 0, outra), 2000);
  assert.equal(limiteSemanalMin('2026-12-14', 1, outra), 1900);
  assert.equal(tetoDiarioMin(integral, com, 0, outra), 450);
  assert.equal(cargaEfetivaMin(parcial, com, 0, outra), 1800);
});
