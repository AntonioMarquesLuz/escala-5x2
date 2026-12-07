import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { montar } from '../site/js/tela/passo-equipe.js';

// A Equipe é só o cadastro: a jornada da pessoa se troca na Escala (testes em pessoa-na-escala-tela.test.js).
const ctxDe = (hoje = '2026-12-10T12:00') => {
  const dados = dadosComEscala();
  dados.jornadas.push({ id: 'j2', nome: 'Meio período', tipo: '5x2', semanalH: 20 });
  const ctx = {
    dados, config: COM_NOTURNO, hoje: () => new Date(hoje), ir() {}, aparelho: { ios: true, atalho: true },
    mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; },
  };
  return ctx;
};
const id = (x) => document.getElementById(x);
const comTela = (ctx, fn) => {
  const desinstalar = instalarDom();
  try { document.body.replaceChildren(...montar(ctx)); fn(); } finally { desinstalar(); }
};

test('a ficha tem só o cadastro; a abertura diz que a jornada se troca na Escala', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    for (const x of ['nome-p1', 'funcao-p1', 'naopode-p1-0', 'fora-p1', 'remover-p1']) assert.ok(id(x), x);
    for (const x of ['jornada-p1', 'rodizio-p1', 'incluir-troca-p1', 'historico-p1', 'folga-p1', 'troca-data-p1']) assert.equal(id(x), null, x);
    assert.ok(document.body.textContent.includes('Cada pessoa entra na primeira jornada da lista. Para trocar a jornada, gere a escala e clique no nome da pessoa.'));
  });
});

test('o cabeçalho mostra a jornada que vale nesta semana', () => {
  const ctx = ctxDe('2026-12-30T12:00');
  ctx.dados.equipe[0].jornadas.push({ desde: '2026-12-28', jornadaId: 'j2', rodizio: 0 });
  comTela(ctx, () => {
    assert.ok(id('cabecalho-p1').textContent.includes('Meio período'));
  });
});
