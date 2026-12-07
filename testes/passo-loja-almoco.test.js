import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, lojaDoAtalho } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { almocosIguais, dadosVazios } from '../site/js/dados/formato.js';
import { simulacaoVazia } from '../site/js/dados/simulacao.js';
import { montar as montarLoja } from '../site/js/tela/passo-loja.js';

const ctxDe = (preparar) => {
  const ctx = {
    dados: dadosVazios(), config: COM_NOTURNO, simulacao: simulacaoVazia(), hoje: () => new Date('2026-12-10T12:00'), ir() {},
    armazenamento: { lerSimulacao: () => null, gravarSimulacao() {} },
    mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; },
  };
  ctx.dados.loja = lojaDoAtalho('loja');
  preparar?.(ctx.dados.loja);
  return ctx;
};

function comTela(conferir, preparar) {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe(preparar);
    document.body.append(...montarLoja(ctx));
    conferir(ctx, (id) => document.getElementById(id));
  } finally { desinstalar(); }
}
const mudar = (el, props) => { Object.assign(el, props); el.dispatch('change'); };

test('"Mesmo almoço todos os dias" vem marcado e mostra a linha única', () => {
  comTela((_, $) => {
    assert.equal($('mesmo-almoco').checked, true);
    assert.ok($('fecha-almoco') && $('almoco-revezamento'));
    assert.equal($('fecha-almoco-0'), null);
  });
});

test('desmarcada: uma linha por dia aberto, e cada dia grava o seu', () => {
  comTela((ctx, $) => {
    mudar($('mesmo-almoco'), { checked: false });
    assert.equal(ctx.dados.loja.almocoPorDia, true);
    for (let i = 0; i < 6; i++) assert.ok($(`fecha-almoco-${i}`), `linha do dia ${i}`);
    assert.equal($('fecha-almoco-6'), null);
    mudar($('fecha-almoco-2'), { checked: true });
    assert.deepEqual(ctx.dados.loja.almocos[2].fechaAlmoco, { inicio: 720, fim: 780 });
    assert.equal(ctx.dados.loja.almocos[1].fechaAlmoco, null);
    assert.equal($('campo-revezamento-2').hidden, true);
    mudar($('almoco-revezamento-4'), { value: '120' });
    assert.equal(ctx.dados.loja.almocos[4].almocoRevezamento, 120);
    assert.equal(ctx.dados.loja.almocos[3].almocoRevezamento, 60);
  });
});

test('abrir o domingo acrescenta a linha do domingo', () => {
  comTela((_, $) => {
    mudar($('mesmo-almoco'), { checked: false });
    assert.equal($('fecha-almoco-6'), null);
    mudar($('fechado-6'), { checked: false });
    assert.ok($('fecha-almoco-6'));
  });
});

test('marcar de novo: todos recebem o almoço do primeiro dia aberto', () => {
  comTela((ctx, $) => {
    mudar($('mesmo-almoco'), { checked: true });
    assert.equal(ctx.dados.loja.almocoPorDia, false);
    assert.deepEqual(ctx.dados.loja.almocos, almocosIguais({ inicio: 720, fim: 780 }, 90));
    assert.ok($('fecha-almoco'));
    assert.equal($('fecha-almoco-0'), null);
  }, (l) => {
    l.almocoPorDia = true;
    l.almocos[0] = { fechaAlmoco: { inicio: 720, fim: 780 }, almocoRevezamento: 90 };
    l.almocos[3].almocoRevezamento = 120;
  });
});
