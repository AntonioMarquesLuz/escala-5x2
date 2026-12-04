import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTexto, listarArquivosDoSite } from './apoio/arquivos.js';

test('toda imagem da página tem texto alternativo', () => {
  for (const img of lerTexto('index.html').match(/<img\b[^>]*>/g) ?? []) assert.match(img, /\salt="/);
});
test('foco nunca é escondido', () => {
  for (const arq of listarArquivosDoSite().filter((a) => a.endsWith('.css')))
    assert.doesNotMatch(lerTexto(arq), /outline\s*:\s*(none|0)\b/, arq);
});
test('movimento reduzido e regiões da página', () => {
  assert.match(lerTexto('css/tema.css'), /prefers-reduced-motion:\s*reduce/);
  const html = lerTexto('index.html');
  for (const t of ['<header', '<main id="tela"', '<footer', 'Pular para o conteúdo']) assert.ok(html.includes(t), t);
});
