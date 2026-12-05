import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { lerBytes, lerTexto, listarArquivosDoSite } from './apoio/arquivos.js';
import { resumoDoSite } from './apoio/versao.mjs';

const sw = lerTexto('sw.js');
const versao = JSON.parse(lerTexto('versao.json'));

test('o número da versão é o mesmo na página, no service worker e no arquivo de versão', () => {
  assert.equal(Number(sw.match(/const VERSAO = (\d+);/)[1]), versao.versao);
  assert.equal(Number(lerTexto('js/versao.js').match(/export const VERSAO = (\d+);/)[1]), versao.versao);
});
test('todo arquivo publicado está na lista de uso sem internet', () => {
  const lista = JSON.parse(sw.match(/const ARQUIVOS = (\[[^\]]*\]);/)[1].replaceAll("'", '"'));
  const FORA = ['sw.js', 'versao.json', 'CNAME'];
  assert.ok(lista.includes('./'));
  assert.deepEqual(lista.filter((a) => a !== './').sort(), listarArquivosDoSite().filter((a) => !FORA.includes(a)).sort());
});
test('o site pesa no máximo 300 KB comprimido', () => {
  const soma = listarArquivosDoSite().reduce((s, a) =>
    s + (/\.(png|woff2)$/.test(a) ? lerBytes(a).length : gzipSync(lerBytes(a)).length), 0);
  assert.ok(soma <= 300 * 1024, `${soma} bytes`);
});
test('arquivo mudou, versão mudou (rode npm run pronto)', () => {
  assert.equal(versao.resumo, resumoDoSite());
});
test('o resumo cobre o sw.js, menos as duas linhas que o próprio script reescreve', () => {
  const comSw = (troca) => (arq) => (arq === 'sw.js' ? Buffer.from(troca(sw)) : lerBytes(arq));
  const base = resumoDoSite();
  assert.notEqual(resumoDoSite(comSw((t) => t.replace('caches.open(CACHE)', 'caches.open(CACHE + 1)'))), base);
  assert.notEqual(resumoDoSite(comSw((t) => t + '// outra linha\n')), base);
  assert.equal(resumoDoSite(comSw((t) => t.replace(/const VERSAO = \d+;/, 'const VERSAO = 9999;'))), base);
  assert.equal(resumoDoSite(comSw((t) => t.replace(/const ARQUIVOS = \[[^\]]*\];/, "const ARQUIVOS = ['./'];"))), base);
});
test('manifesto instalável', () => {
  const m = JSON.parse(lerTexto('manifest.webmanifest'));
  assert.equal(m.display, 'standalone'); assert.equal(m.start_url, './');
  assert.equal(m.theme_color, '#293C36'); assert.equal(m.background_color, '#EFEBE6');
  for (const t of ['192x192', '512x512']) assert.ok(m.icons.some((i) => i.sizes === t && i.type === 'image/png'), t);
});
