import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarCopia, nomeDoArquivo, abrirCopia, importarCopia } from '../site/js/dados/copia.js';
import { criarArmazenamento } from '../site/js/dados/armazenamento.js';
import { dadosVazios, validarDados, FORMATO } from '../site/js/dados/formato.js';
import { dadosComEscala, memoria } from './apoio/fixtures.js';
import { salvarCopia, textoDeApagarTudo } from '../site/js/tela/copia.js';

test('apagar tudo: na tela do conteúdo ilegível manda baixar o conteúdo, nas outras salvar a cópia', () => {
  assert.match(textoDeApagarTudo('lixo'), /baixe o conteúdo antes/);
  assert.doesNotMatch(textoDeApagarTudo('lixo'), /salve uma cópia/);
  assert.match(textoDeApagarTudo(null), /salve uma cópia antes/);
});

test('ida e volta', () => {
  const d = dadosComEscala(), t = montarCopia(d, new Date(2026, 11, 14, 10));
  assert.deepEqual(abrirCopia(t, t.length), { ok: true, dados: validarDados(d).dados });
});
test('recusa arquivo inválido, grande demais e de formato mais novo', () => {
  assert.deepEqual(abrirCopia('isto não é json', 15), { ok: false, erro: 'invalido' });
  assert.deepEqual(abrirCopia('{"app":"outra"}', 15), { ok: false, erro: 'invalido' });
  assert.deepEqual(abrirCopia('{}', 1048577), { ok: false, erro: 'grande-demais' });
  const nova = JSON.stringify({ app: 'escala-5x2', formato: FORMATO + 1, salvoEm: '', dados: {} });
  assert.deepEqual(abrirCopia(nova, nova.length), { ok: false, erro: 'formato-novo' });
});
test('cópia recusada não toca no que estava salvo; cópia válida substitui e libera', () => {
  const s = memoria(), a = criarArmazenamento(s);
  a.ler(); a.gravar(dadosComEscala()); const antes = s.getItem('escala5x2:dados');
  assert.equal(importarCopia(a, 'isto não é json', 15).ok, false);
  assert.equal(s.getItem('escala5x2:dados'), antes); assert.equal(a.liberado(), false);
  const outra = dadosVazios(); outra.loja.nome = 'Loja nova'; const t = montarCopia(outra, new Date());
  assert.equal(importarCopia(a, t, t.length).ok, true);
  assert.equal(a.ler().dados.loja.nome, 'Loja nova'); assert.equal(a.liberado(), true);
});
test('nome do arquivo', () => {
  const dia = new Date(2026, 11, 14, 23, 30);
  assert.equal(nomeDoArquivo('Mercadinho São José/2', dia), 'escala-5x2-mercadinho-sao-jose-2-2026-12-14.json');
  assert.equal(nomeDoArquivo('', dia), 'escala-5x2-2026-12-14.json');
  assert.equal(nomeDoArquivo('<b>..\\x', dia), 'escala-5x2-b-x-2026-12-14.json');
});

// ---- decisão 12
const envelope = (extra = {}) => JSON.stringify({ app: 'escala-5x2', formato: FORMATO, salvoEm: '', dados: dadosVazios(), ...extra });
const abrir = (t) => abrirCopia(t, t.length);

test('montarCopia: chaves, ordem e conteúdo', () => {
  const d = dadosComEscala(), agora = new Date(2026, 11, 14, 10), t = montarCopia(d, agora), o = JSON.parse(t);
  assert.deepEqual(Object.keys(o), ['app', 'formato', 'salvoEm', 'dados']);
  assert.equal(o.app, 'escala-5x2'); assert.equal(o.formato, FORMATO); assert.equal(o.salvoEm, agora.toISOString());
  assert.deepEqual(o.dados, validarDados(d).dados);
  assert.equal(t, JSON.stringify(o));
});
test('montarCopia recusa dado inválido e não mexe no recebido', () => {
  const ruim = dadosComEscala(); ruim.equipe[0].jornadas[0].jornadaId = 'j9';
  assert.throws(() => montarCopia(ruim, new Date()), TypeError);
  const d = dadosComEscala(); d.loja.nome = '  Loja\u0007  '; const antes = structuredClone(d);
  montarCopia(d, new Date()); assert.deepEqual(d, antes);
});
test('abrirCopia: limite de tamanho', () => {
  const t = envelope();
  assert.equal(abrirCopia(t, 1048576).ok, true);
  assert.deepEqual(abrirCopia(t, 1048577), { ok: false, erro: 'grande-demais' });
  assert.deepEqual(abrirCopia('x'.repeat(1048577), 10), { ok: false, erro: 'grande-demais' });
});
test('abrirCopia: envelope que não é objeto', () => {
  for (const t of ['null', '[]', '"x"', '7']) assert.deepEqual(abrir(t), { ok: false, erro: 'invalido' }, t);
});
test('abrirCopia: formato do envelope', () => {
  for (const f of ['1', 0, 1.5]) assert.deepEqual(abrir(envelope({ formato: f })), { ok: false, erro: 'invalido' }, String(f));
  assert.deepEqual(abrir(envelope({ dados: { ...dadosVazios(), formato: FORMATO + 1 } })), { ok: false, erro: 'formato-novo' });
});
test('abrirCopia: campos', () => {
  const d = dadosComEscala(); d.jornadas[0].semanalH = 43;
  assert.deepEqual(abrir(envelope({ dados: d })), { ok: false, erro: 'invalido' });
  const x = dadosVazios(); x.intruso = 1; x.loja.nome = 'Lo\u0001ja';
  const r = abrir(envelope({ dados: x }));
  assert.equal(r.ok, true); assert.equal('intruso' in r.dados, false); assert.equal(r.dados.loja.nome, 'Lo ja');
});
test('abrirCopia nunca lança com entrada que não é texto', () => {
  for (const t of [7, null, undefined, {}]) assert.deepEqual(abrirCopia(t, 5), { ok: false, erro: 'invalido' });
});
test('importarCopia: aparelho sem espaço não libera', () => {
  const s = memoria(), a = criarArmazenamento(s); a.ler();
  s.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); };
  const t = envelope();
  assert.deepEqual(importarCopia(a, t, t.length), { ok: false, erro: 'sem-espaco' });
  assert.equal(a.liberado(), false);
});
test('nomeDoArquivo: corte em 40 e só símbolos', () => {
  const dia = new Date(2026, 11, 14, 23, 30);
  assert.equal(nomeDoArquivo('a'.repeat(39) + ' b c', dia), 'escala-5x2-' + 'a'.repeat(39) + '-2026-12-14.json');
  assert.equal(nomeDoArquivo('!!! 😀 ???', dia), 'escala-5x2-2026-12-14.json');
});
test('a recusa invalido de abrirCopia é congelada', () => assert.ok(Object.isFrozen(abrirCopia('isto não é json', 15))));

test('salvar cópia: se o aparelho recusa a mudança e recarrega, o arquivo sai dos dados de antes, não dos recarregados', async () => {
  const antes = dadosComEscala(), recarregados = dadosVazios();
  const ctx = { dados: antes, hoje: () => new Date(2026, 11, 14, 10), avisar() {}, mudar() { ctx.dados = recarregados; return false; } };
  let blob; const url = URL.createObjectURL;
  const no = () => ({ setAttribute() {}, addEventListener() {}, append() {}, click() {}, remove() {} });
  globalThis.document = { createElement: no, body: no() };
  URL.createObjectURL = (b) => { blob = b; return 'blob:x'; };
  try { salvarCopia(ctx); } finally { URL.createObjectURL = url; delete globalThis.document; }
  const lido = abrirCopia(await blob.text(), blob.size);
  assert.equal(lido.ok, true); assert.equal(lido.dados.equipe.length, 2);
});
