import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarSemana } from '../site/js/motor/apresentacao.js';
import { textoDasSemanas } from '../site/js/saidas/texto-whatsapp.js';
import { COM_NOTURNO, lojaTodosOsDias, pessoa, entradas, turno, escalaFeitaAMao } from './apoio/fixtures.js';

const quatro = (ent, turnos, config) => [0, 1, 2, 3].map((s) => montarSemana(ent, turnos, s, config));
const { entradas: e, turnos } = escalaFeitaAMao('07:00', '21:00');
const texto = textoDasSemanas('Mercadinho', quatro(e, turnos));

test('começo exato: título com emoji, período inteiro, semana 1 e segunda', () => {
  assert.ok(texto.startsWith('📅 *Escala · Mercadinho*\n14/12/2026 a 10/01/2027\n\n*SEMANA 1* · 14/12 a 20/12\n\n*Segunda, 14/12*\np1: Folga\np2: 12:00–21:00, almoço 15:00–16:00\np3: 07:00–16:00, almoço 12:00–13:00'));
});
test('as quatro semanas, em ordem', () => {
  const i = ['*SEMANA 1* · 14/12 a 20/12', '*SEMANA 2* · 21/12 a 27/12', '*SEMANA 3*', '*SEMANA 4* · 04/01 a 10/01'].map((s) => texto.indexOf(s));
  assert.ok(i.every((x, k) => x >= 0 && (k === 0 || x > i[k - 1])));
});
test('feriado em negrito com a marca fora', () => assert.ok(texto.includes('*Sexta, 25/12* (feriado)')));
test('um emoji só', () => assert.equal([...texto.matchAll(/\p{Extended_Pictographic}/gu)].length, 1));
test('termina pedindo o OK', () => assert.equal(texto.trimEnd().split('\n').at(-1), 'Confiram e respondam OK'));
test('rótulo "Sem turno"', () => assert.ok(texto.includes('p3: Sem turno')));
test('nome com quebra de linha não quebra o texto', () => {
  const outra = structuredClone(e); outra.equipe[0].nome = 'Ana\nMaria';
  assert.ok(textoDasSemanas('Mercadinho', quatro(outra, turnos)).includes('Ana Maria: Folga'));
});
test('rótulo "Não pode", turno sem almoço e nome da loja com tab', () => {
  const x = entradas(lojaTodosOsDias('07:00', '21:00'), [pessoa('p1', { naoPode: [1] })]);
  const t = textoDasSemanas('L\tj', quatro(x, [turno('p1', 0, '07:00', '11:00')]));
  assert.ok(t.includes('p1: Não pode')); assert.ok(t.includes('p1: 07:00–11:00\n')); assert.ok(t.startsWith('📅 *Escala · L j*\n'));
});
test('dia fechado e turno que passa da meia-noite', () => {
  const loja = lojaTodosOsDias('18:00', '02:00');
  loja.dias[6] = { ...loja.dias[6], aberto: false };
  const x = entradas(loja, [pessoa('p1')]);
  const t = textoDasSemanas('L', quatro(x, [turno('p1', 0, '18:00', '02:00', ['22:00', '23:00'])], COM_NOTURNO), COM_NOTURNO);
  assert.ok(t.includes('p1: 18:00–02:00, almoço 22:00–23:00'));
  assert.match(t, /\*Domingo, 20\/12\*\np1: (Folga|Sem turno|Não pode)/);
});
