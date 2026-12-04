import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarSemana } from '../site/js/motor/apresentacao.js';
import { textoDaSemana } from '../site/js/saidas/texto-whatsapp.js';
import { lojaTodosOsDias, pessoa, entradas, turno, escalaFeitaAMao } from './apoio/fixtures.js';

const { entradas: e, turnos } = escalaFeitaAMao('07:00', '21:00');
const s0 = montarSemana(e, turnos, 0);
const texto = textoDaSemana('Mercadinho', s0, 0);

test('termina pedindo o OK', () => assert.equal(texto.trimEnd().split('\n').at(-1), 'Confiram e respondam OK'));
test('almoço com início e fim; folga escrita', () => {
  assert.ok(texto.includes('p3: 07:00–16:00, almoço 12:00–13:00')); assert.ok(texto.includes('p1: Folga'));
});
test('nome com quebra de linha não quebra o texto', () => {
  const outra = structuredClone(e); outra.equipe[0].nome = 'Ana\nMaria';
  assert.ok(textoDaSemana('Mercadinho', montarSemana(outra, turnos, 0), 0).includes('Ana Maria: Folga'));
});
test('bloco da segunda, exato', () => {
  assert.equal(texto.split('\n\n').slice(0, 2).join('\n\n'),
    'Escala · Mercadinho\nSemana 1 · 14/12 a 20/12\n\nSegunda, 14/12\np1: Folga\np2: 12:00–21:00, almoço 15:00–16:00\np3: 07:00–16:00, almoço 12:00–13:00');
});
test('feriado na semana 2 e rótulo "Sem turno"', () => {
  assert.ok(textoDaSemana('Mercadinho', montarSemana(e, turnos, 1), 1).includes('Sexta, 25/12 (feriado)'));
  assert.ok(texto.includes('p3: Sem turno'));
});
test('rótulo "Não pode" e turno sem almoço', () => {
  const x = entradas(lojaTodosOsDias('07:00', '21:00'), [pessoa('p1', { naoPode: [1] })]);
  const t = textoDaSemana('L\tj', montarSemana(x, [turno('p1', 0, '07:00', '11:00')], 0), 0);
  assert.ok(t.includes('p1: Não pode')); assert.ok(t.includes('p1: 07:00–11:00\n')); assert.ok(t.startsWith('Escala · L j\n'));
});
