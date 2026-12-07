import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, lojaDoAtalho } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { dadosVazios } from '../site/js/dados/formato.js';
import { simulacaoVazia } from '../site/js/dados/simulacao.js';
import { montar as montarLoja } from '../site/js/tela/passo-loja.js';
import { montar as montarSimular } from '../site/js/tela/simular.js';

const ctxDe = (preparar) => {
  const ctx = {
    dados: dadosVazios(), config: COM_NOTURNO, simulacao: simulacaoVazia(), hoje: () => new Date('2026-12-10T12:00'), ir() {},
    armazenamento: { lerSimulacao: () => null, gravarSimulacao() {} },
    mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; },
  };
  preparar?.(ctx.dados);
  return ctx;
};
const FOLLOWING = 4;
const vem = (a, b) => a.compareDocumentPosition(b) === FOLLOWING;

// Monta a tela no documento, confere a ordem, liga "Horário diferente em cada dia" (redesenha os dias) e confere de novo.
function emDuasPassadas(montar, conferir, preparar) {
  const desinstalar = instalarDom();
  try {
    document.body.append(...montar(ctxDe(preparar)));
    const $ = (id) => document.getElementById(id);
    const dia = () => document.body.querySelector('fieldset.dia-horario');
    conferir($, dia, 'ao montar');
    const porDia = $('horario-por-dia');
    porDia.checked = true; porDia.dispatch('change');
    conferir($, dia, 'depois de redesenhar os dias');
  } finally { desinstalar(); }
}

const ordemBase = ($, dia, quando) => {
  assert.ok(vem($('atalho-loja'), $('horario-por-dia')), `atalhos antes de "Horário diferente" ${quando}`);
  assert.ok(vem($('horario-por-dia'), dia()), `"Horário diferente" antes dos dias ${quando}`);
};

test('passo Loja: tipo de negócio, horário por dia e só então os dias', () => {
  emDuasPassadas(montarLoja, ordemBase);
});

test('passo Loja: o almoço fica dentro do dia, depois de Fecha e antes de Pessoas', () => {
  emDuasPassadas(montarLoja, ($, _dia, quando) => {
    assert.ok(vem($('fecha-0'), $('fecha-almoco-0')), `almoço depois de Fecha ${quando}`);
    assert.ok(vem($('fecha-almoco-0'), $('pessoas-0')), `almoço antes de Pessoas ${quando}`);
    assert.ok(vem($('fecha-almoco-0'), $('almoco-revezamento-0')), `revezamento depois do almoço ${quando}`);
    assert.ok(vem($('almoco-revezamento-0'), $('pessoas-0')), `revezamento antes de Pessoas ${quando}`);
  }, (d) => { d.loja = lojaDoAtalho('loja'); d.loja.horarioPorDia = false; });
});

test('Simular rápido: a mesma ordem e nenhum almoço dentro dos dias', () => {
  emDuasPassadas(montarSimular, ($, dia, quando) => {
    ordemBase($, dia, quando);
    const ids = [...document.body.querySelectorAll('fieldset.dia-horario [id]')].map((e) => e.id);
    assert.deepEqual(ids.filter((id) => id.startsWith('fecha-almoco-') || id.startsWith('almoco-revezamento-')), [], quando);
  });
});
