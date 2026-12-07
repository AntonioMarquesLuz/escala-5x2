import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { montar } from '../site/js/tela/passo-equipe.js';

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
const remontar = (ctx) => { document.body.replaceChildren(...montar(ctx)); };
const comTela = (ctx, fn) => {
  const desinstalar = instalarDom();
  try { remontar(ctx); fn(); } finally { desinstalar(); }
};
const incluir = (data, jornada) => {
  id('troca-data-p1').value = data;
  id('troca-jornada-p1').value = jornada;
  id('incluir-troca-p1').dispatch('click');
};

test('o seletor Jornada lista as jornadas e grava no primeiro período', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    const s = id('jornada-p1');
    assert.deepEqual(s.querySelectorAll('option').map((o) => o.textContent), ['Jornada padrão', 'Meio período']);
    s.value = 'j2'; s.dispatch('change');
    assert.equal(ctx.dados.equipe[0].jornadas[0].jornadaId, 'j2');
  });
});

test('troca numa segunda entra no histórico', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    incluir('2026-12-28', 'j2');
    assert.deepEqual(ctx.dados.equipe[0].jornadas, [{ desde: null, jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j2', rodizio: 0 }]);
    remontar(ctx);
    const t = id('historico-p1').textContent;
    for (const x of ['início', '27/12/2026', '28/12/2026', 'Meio período']) assert.ok(t.includes(x), x);
  });
});

test('troca fora da segunda é recusada com o erro', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    incluir('2026-12-29', 'j2');
    assert.equal(ctx.dados.equipe[0].jornadas.length, 1);
    assert.ok(id('troca-p1-erro').textContent.includes('escolha uma segunda-feira: a troca vale a partir dela'));
  });
});

test('remover troca; o primeiro período não tem botão', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    incluir('2026-12-28', 'j2');
    remontar(ctx);
    assert.equal(id('remover-troca-p1-0'), null);
    id('remover-troca-p1-1').dispatch('click');
    assert.equal(ctx.dados.equipe[0].jornadas.length, 1);
    remontar(ctx);
    assert.equal(id('historico-p1'), null);
  });
});

test('o cabeçalho mostra a jornada que vale nesta semana', () => {
  const ctx = ctxDe('2026-12-30T12:00');
  comTela(ctx, () => {
    incluir('2026-12-28', 'j2');
    remontar(ctx);
    assert.ok(id('cabecalho-p1').textContent.includes('Meio período'));
  });
});

test('com uma só jornada o formulário de troca não aparece; com histórico, a tabela continua', () => {
  const ctx = ctxDe();
  ctx.dados.jornadas.pop();
  comTela(ctx, () => { assert.equal(id('incluir-troca-p1'), null); assert.ok(id('jornada-p1')); });
  ctx.dados.jornadas.push({ id: 'j2', nome: 'Meio período', tipo: '5x2', semanalH: 20 });
  comTela(ctx, () => { assert.ok(id('incluir-troca-p1')); });
  ctx.dados.equipe[0].jornadas.push({ desde: '2026-12-28', jornadaId: 'j1', rodizio: 0 });
  ctx.dados.jornadas.pop();
  comTela(ctx, () => { assert.equal(id('incluir-troca-p1'), null); assert.ok(id('historico-p1')); });
});
