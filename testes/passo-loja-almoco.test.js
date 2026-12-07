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

const volta = () => new Promise((r) => setImmediate(r));
const botoesDoDialogo = () => document.body.querySelectorAll('dialog button'); // [Cancelar, ação]
const diferentes = (l) => {
  l.almocoPorDia = true;
  l.almocos[0] = { fechaAlmoco: { inicio: 720, fim: 780 }, almocoRevezamento: 90 };
  l.almocos[3].almocoRevezamento = 120;
};

test('marcar de novo com almoços diferentes: pergunta e, aceito, todos recebem o do primeiro dia aberto', async () => {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe(diferentes);
    document.body.append(...montarLoja(ctx));
    mudar(document.getElementById('mesmo-almoco'), { checked: true });
    assert.equal(botoesDoDialogo().length, 2, 'a pergunta aparece');
    assert.equal(ctx.dados.loja.almocoPorDia, true, 'nada muda antes da resposta');
    botoesDoDialogo()[1].dispatch('click'); await volta();
    assert.equal(ctx.dados.loja.almocoPorDia, false);
    assert.deepEqual(ctx.dados.loja.almocos, almocosIguais({ inicio: 720, fim: 780 }, 90));
    assert.ok(document.getElementById('fecha-almoco'));
    assert.equal(document.getElementById('fecha-almoco-0'), null);
  } finally { desinstalar(); }
});

test('marcar de novo e recusar: os almoços ficam e a caixa volta a desmarcada', async () => {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe(diferentes);
    const antes = structuredClone(ctx.dados.loja.almocos);
    document.body.append(...montarLoja(ctx));
    const caixa = document.getElementById('mesmo-almoco');
    mudar(caixa, { checked: true });
    botoesDoDialogo()[0].dispatch('click'); await volta();
    assert.equal(caixa.checked, false);
    assert.equal(ctx.dados.loja.almocoPorDia, true);
    assert.deepEqual(ctx.dados.loja.almocos, antes);
    assert.ok(document.getElementById('fecha-almoco-0'), 'continua uma linha por dia');
  } finally { desinstalar(); }
});

test('marcar de novo com os dias abertos iguais: não pergunta', async () => {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe((l) => { l.almocoPorDia = true; l.almocos[6].almocoRevezamento = 120; }); // só o domingo (fechado) difere
    ctx.dados.loja.dias[6].aberto = false;
    document.body.append(...montarLoja(ctx));
    mudar(document.getElementById('mesmo-almoco'), { checked: true }); await volta();
    assert.equal(botoesDoDialogo().length, 0);
    assert.equal(ctx.dados.loja.almocoPorDia, false);
    assert.deepEqual(ctx.dados.loja.almocos, almocosIguais(null, 60));
  } finally { desinstalar(); }
});

test('almoço por dia: o título de cada dia diz que é o almoço, para não parecer a lista de horários', () => {
  comTela((ctx, $) => {
    mudar($('mesmo-almoco'), { checked: false });
    const titulos = [...document.getElementById('bloco-almoco').querySelectorAll('legend')].map((l) => l.textContent);
    assert.equal(titulos[0], 'Almoço de segunda');
    assert.ok(titulos.every((t) => t.startsWith('Almoço de ')));
  });
});
