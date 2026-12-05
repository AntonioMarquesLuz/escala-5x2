import test from 'node:test';
import assert from 'node:assert/strict';
import { paraMinutos, hhmm, medirTurno, tocaNoite, formatarMinutos, formatarSetimos, formatarTrabalho, totalDaSemana } from '../site/js/motor/tempo.js';
import { turno, COM_NOTURNO, comLeitura } from './apoio/fixtures.js';

const CASOS = [   // entrada, saída, almoço, sétimos, texto
  ['22:00', '05:00', null,               3360, '8h00min00s'],
  ['22:00', '06:00', ['02:00', '03:00'], 3360, '8h00min00s'],
  ['18:00', '02:00', ['21:00', '22:00'], 3180, '7h34min17s'],
  ['14:00', '23:00', ['18:00', '19:00'], 3420, '8h08min34s'],
  ['14:30', '23:00', ['18:00', '19:00'], 3210, '7h38min34s'],
  ['14:15', '23:00', ['18:00', '19:00'], 3315, '7h53min34s'],
  ['00:00', '08:00', ['04:00', '05:00'], 3180, '7h34min17s'],
  ['04:00', '13:00', ['09:00', '10:00'], 3420, '8h08min34s'],
  ['21:30', '05:30', ['01:00', '02:00'], 3330, '7h55min43s'],
  ['17:00', '01:30', ['21:30', '22:30'], 3330, '7h55min43s'],
  ['08:00', '17:00', ['12:00', '13:00'], 3360, '8h00min00s'],
  ['08:00', '17:24', ['12:00', '13:00'], 3528, '8h24min00s'],
];
for (const [ini, fim, alm, setimos, texto] of CASOS) test(`${ini}–${fim}`, () => {
  const m = medirTurno(turno('p1', 0, ini, fim, alm), COM_NOTURNO);
  assert.equal(m.setimos, setimos); assert.equal(formatarSetimos(m.setimos), texto);
});
test('prorrogação desligada', () => {
  const sem = comLeitura('prorrogacao', false);
  assert.equal(medirTurno(turno('p1', 0, '22:00', '06:00', ['02:00', '03:00']), sem).setimos, 3300);   // 7h51min26s
  assert.equal(formatarSetimos(3300), '7h51min26s');
  assert.equal(medirTurno(turno('p1', 0, '21:30', '05:30', ['01:00', '02:00']), sem).setimos, 3300);
});
// medirTurno não lê o dia: a semana em que o turno conta está em gerador-noturno.test.js.
test('turno de domingo 22:00–06:00 mede 8h de trabalho', () => {
  assert.equal(medirTurno(turno('p1', 6, '22:00', '06:00', ['02:00', '03:00']), COM_NOTURNO).setimos, 3360);
});
test('a chave do noturno não muda a conta', () => {
  assert.equal(medirTurno(turno('p1', 0, '22:00', '06:00', ['02:00', '03:00'])).setimos, 3360);   // referência: noturno desligado
});
test('trechos do turno', () => {
  const m = medirTurno(turno('p1', 0, '22:00', '06:00', ['02:00', '03:00']), COM_NOTURNO);
  assert.deepEqual(m.trechos.map((t) => [t.relogioMin, t.setimos]), [[240, 1920], [180, 1440]]);
  assert.equal(m.relogioMin, 420); assert.equal(m.diurnosMin, 0); assert.equal(m.reduzidosMin, 420);
});
test('toca a noite', () => {
  assert.equal(tocaNoite(turno('p1', 0, '14:00', '22:00')), false);
  assert.equal(tocaNoite(turno('p1', 0, '14:00', '22:30')), true);
  assert.equal(tocaNoite(turno('p1', 0, '04:30', '12:00')), true);
  assert.equal(tocaNoite(turno('p1', 0, '05:00', '13:00')), false);
});
test('formatos', () => {
  assert.equal(formatarMinutos(480), '8h'); assert.equal(formatarMinutos(504), '8h24');
  assert.equal(formatarMinutos(45), '45min'); assert.equal(formatarMinutos(2160), '36h');
  assert.equal(formatarTrabalho(3360), '8h'); assert.equal(formatarTrabalho(3180), '7h34min17s');
  assert.equal(hhmm(1560), '02:00'); assert.equal(paraMinutos('17:24'), 1044);
});
test('total da semana com hora noturna', () => {
  const semana = [0, 1, 2, 3, 4].map((d) => turno('p1', d, '18:00', '02:00', ['21:00', '22:00']));
  assert.equal(totalDaSemana(semana, COM_NOTURNO).texto, '15h diurnas + 20h noturnas × 8/7 = 37h51min26s');
  assert.equal(totalDaSemana([turno('p1', 0, '08:00', '17:00', ['12:00', '13:00'])]).texto, '8h');
});
test('total da semana só com horas noturnas', () => {
  const semana = [0, 1, 2, 3, 4].map((d) => turno('p1', d, '22:00', '06:00', ['02:00', '03:00']));
  assert.equal(totalDaSemana(semana, COM_NOTURNO).texto, '35h noturnas × 8/7 = 40h');
});
