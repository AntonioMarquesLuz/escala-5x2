import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { dadosVazios } from '../site/js/dados/formato.js';
import { simulacaoVazia } from '../site/js/dados/simulacao.js';
import { montar as montarLoja } from '../site/js/tela/passo-loja.js';
import { montar as montarSimular } from '../site/js/tela/simular.js';

const ctxDe = () => {
  const ctx = {
    dados: dadosVazios(), config: COM_NOTURNO, simulacao: simulacaoVazia(), hoje: () => new Date('2026-12-10T12:00'), ir() {},
    armazenamento: { lerSimulacao: () => null, gravarSimulacao() {} },
    mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; },
  };
  return ctx;
};
const FOLLOWING = 4;
const vem = (a, b) => a.compareDocumentPosition(b) === FOLLOWING;

// Monta a tela no documento, confere a ordem, liga "Horário diferente em cada dia" (redesenha os dias) e confere de novo.
function emDuasPassadas(montar, conferir) {
  const desinstalar = instalarDom();
  try {
    document.body.append(...montar(ctxDe()));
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
  assert.ok(vem($('horario-por-dia'), $('fecha-almoco')), `"Horário diferente" antes do almoço ${quando}`);
  assert.ok(vem($('fecha-almoco'), dia()), `almoço antes dos dias ${quando}`);
};

test('passo Loja: tipo de negócio, horário por dia, fecha para o almoço e só então os dias', () => {
  emDuasPassadas(montarLoja, ordemBase);
});

test('passo Loja: a duração do almoço em revezamento fica logo depois do fechamento do almoço, antes dos dias', () => {
  emDuasPassadas(montarLoja, ($, dia, quando) => {
    assert.ok(vem($('fecha-almoco'), $('almoco-revezamento')), `revezamento depois do almoço ${quando}`);
    assert.ok(vem($('almoco-revezamento'), dia()), `revezamento antes dos dias ${quando}`);
  });
});

test('Simular rápido: a mesma ordem', () => {
  emDuasPassadas(montarSimular, ordemBase);
});
