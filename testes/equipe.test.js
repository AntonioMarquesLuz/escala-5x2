import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, lojaTodosOsDias, pessoa } from './apoio/fixtures.js';
import { lerTexto } from './apoio/arquivos.js';
import { dadosVazios, validarDados } from '../site/js/dados/formato.js';
import { mostraCampoDaNoite, novaPessoa, podeAdicionar, validarPessoa } from '../site/js/dados/equipe.js';
import { jornadaPadrao } from '../site/js/dados/jornadas.js';

const J = [jornadaPadrao()];

test('cada pessoa nova tem um id só dela, mesmo com nomes iguais', () => {
  const equipe = [pessoa('p1', { nome: 'Ana' }), pessoa('p4', { nome: 'Ana' })];
  assert.equal(novaPessoa(equipe, J).id, 'p5'); assert.equal(novaPessoa([], J).id, 'p1');
  assert.deepEqual(novaPessoa([], J).jornadas, [{ desde: null, jornadaId: 'j1', rodizio: 0 }]);
});
test('limite de 30 pessoas', () => {
  const trinta = Array.from({ length: 30 }, (_, i) => pessoa('p' + (i + 1)));
  assert.equal(podeAdicionar(trinta), false); assert.equal(podeAdicionar(trinta.slice(1)), true);
});
test('nome', () => {
  assert.deepEqual(validarPessoa(pessoa('p1', { nome: '   ' })), ['nome-vazio']);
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
  assert.deepEqual(novaPessoa([], J), {
    id: 'p1', nome: '', funcao: '', jornadas: [{ desde: null, jornadaId: 'j1', rodizio: 0 }],
    folgaPreferida: null, naoPode: [], naoTrabalhaNoite: false, foraDaEscala: false,
  });
  assert.equal(validarDados({ ...dadosVazios(), equipe: [{ ...novaPessoa([], J), nome: 'Ana' }] }).ok, true);
});
test('o id novo compara números, não texto, e a equipe não muda', () => {
  const equipe = [pessoa('p2'), pessoa('p10')], antes = structuredClone(equipe);
  assert.equal(novaPessoa(equipe, J).id, 'p11');
  assert.deepEqual(equipe, antes);
});
test('a pessoa só tem o erro do nome vazio', () => {
  assert.deepEqual(validarPessoa(pessoa('p1', { nome: '' })), ['nome-vazio']);
  assert.deepEqual(validarPessoa(pessoa('p1', { carga: 40 })), []);
});
test('as duas telas carregam sem DOM', async () => {
  for (const arq of ['passo-loja.js', 'passo-equipe.js']) {
    assert.equal(typeof (await import('../site/js/tela/' + arq)).montar, 'function', arq);
  }
});

test('trocar a última pessoa por outra não deixa a escala "em dia"', async () => {
  const { dadosComEscala } = await import('./apoio/fixtures.js');
  const { situacaoDaEscala } = await import('../site/js/dados/situacao.js');
  const { removerPessoa } = await import('../site/js/dados/equipe.js');
  const d = dadosComEscala(), hoje = new Date(2026, 11, 14, 9);
  removerPessoa(d, 'p2');
  assert.equal(d.equipe.some((p) => p.id === 'p2'), false);
  assert.equal(d.escala.turnos.some((t) => t.pessoaId === 'p2'), false);
  d.equipe.push({ ...novaPessoa(d.equipe, d.jornadas), nome: 'Bia' });      // reaproveita o id p2
  const s = situacaoDaEscala(d, hoje);
  assert.equal(s.desatualizada, true); assert.equal(s.podeSair, false);
});

// DOM mínimo para chamar `el` sem navegador: guarda atributos, filhos e ouvintes
const comDocumentoFalso = async (corpo) => {
  const guardado = globalThis.document;
  const cria = (tag) => ({
    tag, atributos: {}, filhos: [], ouvintes: {},
    setAttribute(k, v) { this.atributos[k] = String(v); }, addEventListener(n, f) { this.ouvintes[n] = f; }, append(...f) { this.filhos.push(...f); },
  });
  globalThis.document = { createElement: cria, createElementNS: (_, tag) => cria(tag) };
  try { return await corpo(); } finally { globalThis.document = guardado; }
};

test('"Voltar ao início" só sai quando `antes` deixa; sem `antes`, sai sempre', () => comDocumentoFalso(async () => {
  const { voltarAoInicio } = await import('../site/js/tela/dom.js');
  let foi = 0, impediu = 0, deixa = false;
  const ctx = { ir: (rota) => { assert.equal(rota, '#/'); foi++; } }, evento = { preventDefault: () => impediu++ };
  const link = voltarAoInicio(ctx, () => deixa);
  link.ouvintes.click(evento);
  assert.deepEqual([foi, impediu], [0, 1]);
  deixa = true; link.ouvintes.click(evento);
  assert.deepEqual([foi, impediu], [1, 2]);
  voltarAoInicio(ctx).ouvintes.click(evento);
  assert.equal(foi, 2);
}));
test('a tela Equipe segura o "Voltar ao início" com o nome ainda não adicionado', () => {
  assert.match(lerTexto('js/tela/passo-equipe.js'), /voltarAoInicio\(ctx, pendente\)/);
});
