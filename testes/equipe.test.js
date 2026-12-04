import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, lojaTodosOsDias, pessoa } from './apoio/fixtures.js';
import { lerTexto } from './apoio/arquivos.js';
import { dadosVazios, validarDados } from '../site/js/dados/formato.js';
import { mostraCampoDaNoite, novaPessoa, podeAdicionar, validarPessoa } from '../site/js/dados/equipe.js';

test('cada pessoa nova tem um id só dela, mesmo com nomes iguais', () => {
  const equipe = [pessoa('p1', { nome: 'Ana' }), pessoa('p4', { nome: 'Ana' })];
  assert.equal(novaPessoa(equipe).id, 'p5'); assert.equal(novaPessoa([]).id, 'p1'); assert.equal(novaPessoa([]).carga, 40);
});
test('limite de 30 pessoas', () => {
  const trinta = Array.from({ length: 30 }, (_, i) => pessoa('p' + (i + 1)));
  assert.equal(podeAdicionar(trinta), false); assert.equal(podeAdicionar(trinta.slice(1)), true);
});
test('nome e carga', () => {
  assert.deepEqual(validarPessoa(pessoa('p1', { nome: '   ' })), ['nome-vazio']);
  for (const carga of [3, 41, 4.5]) assert.deepEqual(validarPessoa(pessoa('p1', { carga })), ['carga-fora']);
  assert.deepEqual(validarPessoa(pessoa('p1', { carga: 4 })), []);
});
test('o campo da noite só aparece com a chave ligada e loja noturna', () => {
  assert.equal(mostraCampoDaNoite(lojaTodosOsDias('18:00', '02:00'), COM_NOTURNO), true);
  assert.equal(mostraCampoDaNoite(lojaTodosOsDias('18:00', '02:00')), false);
  assert.equal(mostraCampoDaNoite(lojaTodosOsDias('08:00', '18:00'), COM_NOTURNO), false);
});
test('campos de nome sem preenchimento automático', () => {
  for (const arq of ['js/tela/passo-loja.js', 'js/tela/passo-equipe.js']) assert.match(lerTexto(arq), /autocomplete:\s*'off'/, arq);
});

test('a pessoa nova começa em tempo integral, sem restrição, e o armazenamento a aceita', () => {
  assert.deepEqual(novaPessoa([]), {
    id: 'p1', nome: '', funcao: '', carga: 40, folgaPreferida: null, naoPode: [], naoTrabalhaNoite: false, foraDaEscala: false,
  });
  assert.equal(validarDados({ ...dadosVazios(), equipe: [{ ...novaPessoa([]), nome: 'Ana' }] }).ok, true);
});
test('o id novo compara números, não texto, e a equipe não muda', () => {
  const equipe = [pessoa('p2'), pessoa('p10')], antes = structuredClone(equipe);
  assert.equal(novaPessoa(equipe).id, 'p11');
  assert.deepEqual(equipe, antes);
});
test('nome vazio e carga fora vêm juntos, nessa ordem', () => {
  assert.deepEqual(validarPessoa(pessoa('p1', { nome: '', carga: 50 })), ['nome-vazio', 'carga-fora']);
  assert.deepEqual(validarPessoa(pessoa('p1', { carga: 40 })), []);
});
test('as duas telas carregam sem DOM', async () => {
  for (const arq of ['passo-loja.js', 'passo-equipe.js']) {
    assert.equal(typeof (await import('../site/js/tela/' + arq)).montar, 'function', arq);
  }
});
