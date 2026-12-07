import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidirEntrada } from '../site/js/tela/acesso.js';
import { textoDaRecusa } from '../site/js/tela/copia.js';
import { lugarInicial, ROTAS, DO_MODO_COMPLETO } from '../site/js/tela/rotas.js';
import { listarArquivosDoSite, lerTexto } from './apoio/arquivos.js';

const ap = (x) => ({ ios: false, safari: false, atalho: false, embutido: false, ...x });
for (const [nome, aparelho, liberado, esperado] of [
  ['iPhone no Safari, mesmo liberado', ap({ ios: true, safari: true }), true, 'passo-a-passo'],
  ['iPhone no Safari, sem código', ap({ ios: true, safari: true }), false, 'passo-a-passo'],
  ['iPhone no atalho, sem código', ap({ ios: true, safari: true, atalho: true }), false, 'pedir-codigo'],
  ['iPhone no atalho, liberado', ap({ ios: true, safari: true, atalho: true }), true, 'entrar'],
  ['iPhone em outro navegador', ap({ ios: true }), true, 'abrir-no-safari'],
  ['dentro do Instagram', ap({ embutido: true }), true, 'abrir-no-navegador'],
  ['embutido vence tudo', ap({ ios: true, safari: true, atalho: true, embutido: true }), true, 'abrir-no-navegador'],
  ['Android ou computador, sem código', ap({}), false, 'pedir-codigo'],
  ['Android ou computador, liberado', ap({}), true, 'entrar'],
]) test(nome, () => assert.equal(decidirEntrada({ aparelho, liberado }), esperado));

test('textos da recusa de cópia', () => {
  assert.equal(textoDaRecusa('grande-demais'), 'arquivo grande demais (mais de 1 MB)');
  assert.equal(textoDaRecusa('invalido'), 'este arquivo não é uma cópia do Gerador de Escalas');
  assert.equal(textoDaRecusa('formato-novo'), 'esta cópia foi feita numa versão mais nova; atualize a ferramenta e tente de novo');
  assert.equal(textoDaRecusa('sem-espaco'), 'este aparelho não deixou guardar a cópia; nada foi alterado');
});

test('rotas', () => {
  assert.deepEqual(ROTAS, ['#/', '#/simular', '#/loja', '#/jornadas', '#/equipe', '#/escala']);
  assert.deepEqual(DO_MODO_COMPLETO, ['#/loja', '#/jornadas', '#/equipe', '#/escala']);
});

const inicio = { rota: '#/', semana: 0, dia: 0 };
for (const [hash, guardada, esperado] of [
  ['', null, inicio],
  ['', { rota: '#/escala', semana: 2, dia: 5 }, { rota: '#/escala', semana: 2, dia: 5 }],
  ['#/simular', { rota: '#/escala', semana: 1, dia: 0 }, { rota: '#/simular', semana: 1, dia: 0 }],
  ['#/nada', { rota: '#/nada' }, inicio],
  ['', { rota: 5, semana: 4, dia: 7 }, inicio],
  ['', { rota: '#/loja', semana: -1, dia: 1.5 }, { rota: '#/loja', semana: 0, dia: 0 }],
  ['', { semana: '2', dia: null }, inicio],
  ['', [], inicio],
  ['', 'x', inicio],
]) test(`lugar inicial de ${JSON.stringify(hash)} com ${JSON.stringify(guardada)}`, () =>
  assert.deepEqual(lugarInicial(hash, guardada), esperado));

test('o campo do código desliga a correção do teclado', () => {
  const t = lerTexto('js/tela/acesso.js');
  for (const p of ["autocapitalize: 'none'", "autocorrect: 'off'", "autocomplete: 'off'", "spellcheck: 'false'"])
    assert.ok(t.includes(p), p);
});

test('a página tem o lugar dos avisos antes do conteúdo e liga as telas', () => {
  const html = lerTexto('index.html');
  const aviso = html.indexOf('<div id="avisos" role="status" aria-live="polite">');
  assert.ok(aviso > -1 && aviso < html.indexOf('<main id="tela">'));
  assert.ok(html.includes('css/telas.css'));
});

test('nenhum diálogo do navegador', () => {
  for (const arq of listarArquivosDoSite().filter((a) => a.startsWith('js/')))
    assert.doesNotMatch(lerTexto(arq), /\b(?:confirm|alert|prompt)\s*\(/, arq);
});
