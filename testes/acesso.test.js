import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { normalizarCodigo, conferirCodigo } from '../site/js/acesso.js';

// a palavra do evento nunca aparece aqui
const resumoDe = (t) => createHash('sha256').update(t).digest('hex');
test('compara sem maiúsculas, sem acentos e sem espaços', async () => {
  assert.equal(normalizarCodigo('  Árvore  GRANDE '), 'arvoregrande');
  assert.equal(await conferirCodigo(' Árvore grande', resumoDe('arvoregrande')), true);
  assert.equal(await conferirCodigo('arvore pequena', resumoDe('arvoregrande')), false);
});
test('normalizar tira marcas, tabs e quebras', () => {
  assert.equal(normalizarCodigo('ÇÃO  é\tÕ\n'), 'caoeo');
});
test('vazio nunca confere, nem contra o resumo do vazio', async () => {
  for (const t of ['', '   ']) assert.equal(await conferirCodigo(t, resumoDe('')), false);
  assert.equal(await conferirCodigo(''), false);
});
test('palavra inventada contra o resumo padrão', async () => {
  assert.equal(await conferirCodigo('palavra inventada qualquer'), false);
});
test('acento e emoji (UTF-8)', async () => {
  assert.equal(await conferirCodigo('Ação 🎉', resumoDe('acao🎉')), true);
});
test('sem crypto.subtle rejeita em vez de dizer "errado"', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  try { await assert.rejects(conferirCodigo('abc', resumoDe('abc')), Error); }
  finally { Object.defineProperty(globalThis, 'crypto', original); }
});
