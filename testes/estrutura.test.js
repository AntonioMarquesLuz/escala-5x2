import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listarArquivosDoSite, lerTexto } from './apoio/arquivos.js';

const html = lerTexto('index.html');
const DE_TEXTO = /\.(html|css|js|svg|webmanifest|json)$/;

test('a página só aceita recursos do próprio site', () => {
  assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'">`));
});
test('fica fora dos buscadores até o evento', () => {
  assert.ok(html.includes('<meta name="robots" content="noindex">'));
});
test('página em português e sem bloquear o zoom', () => {
  assert.ok(html.includes('<html lang="pt-BR">'));
  assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
});
test('sem script nem estilo embutido', () => {
  assert.doesNotMatch(html, /<style/i);
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  for (const s of html.match(/<script\b[^>]*>/gi) ?? []) assert.match(s, /\ssrc="/);
});
test('nada sai do aparelho', () => {
  for (const arq of listarArquivosDoSite().filter((a) => DE_TEXTO.test(a))) {
    const t = lerTexto(arq);
    assert.doesNotMatch(t, /XMLHttpRequest|sendBeacon|WebSocket|EventSource/, arq);
    if (arq !== 'sw.js' && arq !== 'js/atualizacao.js') assert.doesNotMatch(t, /\bfetch\s*\(/, arq);
    for (const url of t.match(/https?:\/\/[^\s"'`)<]+/g) ?? []) {
      const permitida = url.startsWith('http://www.w3.org/')
        || (arq === 'js/config.js' && url.startsWith('https://wa.me/'));
      assert.ok(permitida, `${arq}: ${url}`);
    }
  }
});
test('nome nunca vira HTML', () => {
  for (const arq of listarArquivosDoSite().filter((a) => a.startsWith('js/')))
    assert.doesNotMatch(lerTexto(arq), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, arq);
});
test('o arquivo do domínio aponta para o endereço da ferramenta', () => {
  assert.equal(lerTexto('CNAME').trim(), 'escala.esteniogroup.com.br');
});
