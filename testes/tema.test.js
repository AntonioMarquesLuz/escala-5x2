import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listarArquivosDoSite, lerTexto, lerBytes } from './apoio/arquivos.js';

const tema = lerTexto('css/tema.css');
test('as três cores da marca estão no tema', () => {
  for (const linha of ['--cor-marca-verde: #293C36;', '--cor-marca-creme: #EFEBE6;', '--cor-marca-cinza: #818181;'])
    assert.ok(tema.includes(linha), linha);
});
test('a Sora é servida pelo próprio site', () => {
  assert.match(tema, /@font-face\s*{[^}]*font-family:\s*"Sora"[^}]*url\("\.\.\/fontes\/sora-latin\.woff2"\)[^}]*font-display:\s*swap/s);
  assert.equal(lerBytes('fontes/sora-latin.woff2').subarray(0, 4).toString('latin1'), 'wOF2');
  assert.match(lerTexto('fontes/OFL.txt'), /SIL OPEN FONT LICENSE/i);
});
test('cor só existe no tema', () => {
  const COR = /#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?\b|\b(rgb|hsl)a?\(/;
  for (const arq of listarArquivosDoSite().filter((a) => /\.(css|js)$/.test(a) && a !== 'css/tema.css'))
    assert.doesNotMatch(lerTexto(arq), COR, arq);
});
test('ícones PNG nos três tamanhos', () => {
  for (const n of [180, 192, 512]) {
    const b = lerBytes(`marca/icone-${n}.png`);
    assert.equal(b.readUInt32BE(16), n); assert.equal(b.readUInt32BE(20), n);
  }
});
test('logos sem o quadrado de fundo', () => {
  const FUNDO = 'M0.00 1080.00L1080.00 1080.00L1080.00 0.00L0.00 0.00Z';
  for (const arq of ['marca/logo-nome-claro.svg', 'marca/logo-nome-escuro.svg']) {
    assert.ok(!lerTexto(arq).includes(FUNDO), arq);
    assert.match(lerTexto(arq), /viewBox="[^"]+" width="[\d.]+" height="[\d.]+"/, arq);
  }
  assert.ok(lerTexto('marca/icone-app.svg').includes(FUNDO));
});
test('rodapé com o aviso e as fontes legais', () => {
  const html = lerTexto('index.html');
  for (const t of ['Constituição Federal', 'EC 141/2026', 'CLT', 'Lei 10.101/2000', 'Lei 605/1949', 'Falar com a consultoria'])
    assert.ok(html.includes(t), t);
  assert.ok(html.includes('<meta name="theme-color" content="#293C36">'));
});
