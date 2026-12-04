import { test } from 'node:test';
import assert from 'node:assert/strict';
import { movimentoFacil } from './apoio/movimentos.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { calcularCobertura } from '../site/js/motor/cobertura.js';
import { lojaTodosOsDias, pessoa, entradas, turno } from './apoio/fixtures.js';

const semErro = (e, t) => conferir(e, t).filter((a) => a.nivel === 'erro');
const falta = (e, t) => calcularCobertura(e.loja, t).faltaTotalMin;
// Loja aberta só às segundas, 08:00-12:30.
function soSegundas() {
  const loja = lojaTodosOsDias('08:00', '12:30');
  for (let w = 1; w <= 6; w++) loja.dias[w].aberto = false;
  return loja;
}
const DIAS = [0, 7, 14, 21];

test('acha um turno novo', () => {
  const e = entradas(lojaTodosOsDias('08:00', '18:00'), [pessoa('p1')]);
  const r = movimentoFacil(e, []);
  assert.ok(Array.isArray(r));
  assert.equal(r.length, 1);
  assert.deepEqual(semErro(e, r), []);
  assert.ok(falta(e, r) < falta(e, []));
});

test('acha meia hora a mais numa ponta', () => {
  const e = entradas(soSegundas(), [pessoa('p1')]);
  const turnos = DIAS.map((d) => turno('p1', d, '08:00', '12:00'));
  const r = movimentoFacil(e, turnos);
  assert.ok(Array.isArray(r));
  assert.equal(r.length, 4);
  const mudou = r.filter((t, i) => t !== turnos[i]);
  assert.equal(mudou.length, 1);
  const i = r.indexOf(mudou[0]);
  assert.equal(mudou[0].dia, turnos[i].dia);
  assert.equal(mudou[0].inicio, turnos[i].inicio);
  assert.equal(mudou[0].fim, 750);
  assert.deepEqual(semErro(e, r), []);
  assert.ok(falta(e, r) < falta(e, turnos));
});

test('devolve null quando não sobra movimento', () => {
  const e = entradas(soSegundas(), [pessoa('p1')]);
  assert.equal(movimentoFacil(e, DIAS.map((d) => turno('p1', d, '08:00', '12:30'))), null);
});

test('movimento que a pessoa não pode fazer não conta', () => {
  const e = entradas(soSegundas(), [pessoa('p1', { naoPode: [0] })]);
  assert.equal(movimentoFacil(e, []), null);
});
