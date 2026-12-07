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
const porSemana = (l) => { l.horarioPorDia = false; };
const mudar = (el, props) => { Object.assign(el, props); el.dispatch('change'); };

test('cada dia aberto tem o seu almoço dentro do bloco do dia', () => {
  comTela((_, $) => {
    assert.ok($('fecha-almoco-0') && $('fecha-almoco-5'));
    assert.equal($('fecha-almoco-6'), null);
    assert.equal($('mesmo-almoco'), null);
    assert.equal($('bloco-almoco'), null);
    const legendas = [...document.body.querySelectorAll('legend')].map((l) => l.textContent);
    assert.ok(legendas.every((t) => !t.startsWith('Almoço de')));
    const pai = $('fecha-almoco-0').closest('fieldset');
    assert.ok(pai.querySelector('[id="abre-0"]'), 'mesmo fieldset do horário');
  }, porSemana);
});

test('Segunda a sexta grava o mesmo almoço nos 5 dias', () => {
  comTela((ctx, $) => {
    const sabado = structuredClone(ctx.dados.loja.almocos[5]);
    mudar($('fecha-almoco-0'), { checked: true });
    for (let i = 0; i < 5; i++) assert.deepEqual(ctx.dados.loja.almocos[i].fechaAlmoco, { inicio: 720, fim: 780 });
    assert.deepEqual(ctx.dados.loja.almocos[5], sabado);
    assert.equal(ctx.dados.loja.almocoPorDia, true);
  }, porSemana);
});

test('revezamento de sábado grava só o sábado', () => {
  comTela((ctx, $) => {
    mudar($('almoco-revezamento-5'), { value: '120' });
    assert.equal(ctx.dados.loja.almocos[5].almocoRevezamento, 120);
    assert.equal(ctx.dados.loja.almocos[0].almocoRevezamento, 60);
  }, porSemana);
});

test('com todos os almoços iguais, almocoPorDia grava false', () => {
  comTela((ctx, $) => {
    mudar($('almoco-revezamento-5'), { value: '120' });
    assert.equal(ctx.dados.loja.almocoPorDia, true);
    mudar($('almoco-revezamento-5'), { value: '60' });
    assert.equal(ctx.dados.loja.almocoPorDia, false);
  }, porSemana);
});

test('dado salvo com almoços diferentes entre segunda e sexta abre por dia e não regrava', () => {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe((l) => { l.almocoPorDia = true; l.almocos[1].almocoRevezamento = 120; });
    let gravou = 0;
    const mudarOriginal = ctx.mudar;
    ctx.mudar = (...a) => { gravou++; return mudarOriginal(...a); };
    document.body.append(...montarLoja(ctx));
    assert.equal(document.getElementById('horario-por-dia').checked, true);
    const marcada = document.getElementById('almoco-revezamento-1').children.find((o) => o.hasAttribute('selected'));
    assert.equal(marcada.value, '120');
    assert.equal(gravou, 0);
  } finally { desinstalar(); }
});

const volta = () => new Promise((r) => setImmediate(r));
const botoesDoDialogo = () => document.body.querySelectorAll('dialog button'); // [Cancelar, ação]
const soAlmocoDifere = (l) => { l.almocoPorDia = true; l.almocos[1].almocoRevezamento = 120; l.almocos[3].fechaAlmoco = { inicio: 720, fim: 780 }; };

test('desmarcar Horário diferente quando só o almoço difere: pergunta e, aceito, copia o almoço da segunda', async () => {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe(soAlmocoDifere);
    document.body.append(...montarLoja(ctx));
    mudar(document.getElementById('horario-por-dia'), { checked: false });
    assert.equal(botoesDoDialogo().length, 2, 'a pergunta aparece');
    botoesDoDialogo()[1].dispatch('click'); await volta();
    for (let i = 1; i < 5; i++) assert.deepEqual(ctx.dados.loja.almocos[i], ctx.dados.loja.almocos[0]);
    assert.equal(ctx.dados.loja.horarioPorDia, false);
  } finally { desinstalar(); }
});

test('desmarcar Horário diferente e recusar: nada muda e a caixa volta marcada', async () => {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe(soAlmocoDifere);
    const antes = structuredClone(ctx.dados.loja.almocos);
    document.body.append(...montarLoja(ctx));
    const caixa = document.getElementById('horario-por-dia');
    mudar(caixa, { checked: false });
    botoesDoDialogo()[0].dispatch('click'); await volta();
    assert.equal(caixa.checked, true);
    assert.deepEqual(ctx.dados.loja.almocos, antes);
  } finally { desinstalar(); }
});

test('fechar e reabrir um dia mantém o almoço dele', () => {
  comTela((ctx, $) => {
    const antes = structuredClone(ctx.dados.loja.almocos[2].fechaAlmoco);
    assert.deepEqual(antes, { inicio: 720, fim: 780 });
    mudar($('fechado-2'), { checked: true });
    mudar($('fechado-2'), { checked: false });
    assert.deepEqual(ctx.dados.loja.almocos[2].fechaAlmoco, antes);
    assert.ok($('fecha-almoco-2').checked);
  }, (l) => { l.horarioPorDia = true; l.almocos[2].fechaAlmoco = { inicio: 720, fim: 780 }; l.almocoPorDia = true; });
});

test('aplicar um tipo de negócio com almoços diferentes de terça a sexta mantém "Horário diferente" marcado', async () => {
  const desinstalar = instalarDom();
  try {
    const ctx = ctxDe((l) => { l.horarioPorDia = false; l.almocoPorDia = true; l.almocos[1].almocoRevezamento = 120; });
    document.body.append(...montarLoja(ctx));
    document.getElementById('atalho-loja').dispatch('click'); await volta();
    assert.equal(document.getElementById('horario-por-dia').checked, true);
    assert.equal(ctx.dados.loja.horarioPorDia, true);
    const marcada = document.getElementById('almoco-revezamento-1').children.find((o) => o.hasAttribute('selected'));
    assert.equal(marcada.value, '120');
    assert.equal(ctx.dados.loja.almocos[1].almocoRevezamento, 120);
  } finally { desinstalar(); }
});

test('almocoPorDia com a segunda fechada: a base é o primeiro dia aberto', () => {
  comTela((ctx, $) => {
    assert.equal($('fecha-almoco-0'), null, 'segunda fechada não tem almoço');
    mudar($('almoco-revezamento-5'), { value: '60' });
    assert.equal(ctx.dados.loja.almocoPorDia, false);
    mudar($('almoco-revezamento-5'), { value: '90' });
    assert.equal(ctx.dados.loja.almocoPorDia, true);
  }, (l) => { l.horarioPorDia = true; l.dias[0].aberto = false; l.almocos[0].almocoRevezamento = 120; });
});
