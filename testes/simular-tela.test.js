import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, lojaDoAtalho } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { simulacaoVazia } from '../site/js/dados/simulacao.js';
import { montar } from '../site/js/tela/simular.js';

// Loja aberta muitas horas com 1 pessoa na equipe: falta gente.
const ctxFalta = () => ({
  config: COM_NOTURNO, simulacao: { ...simulacaoVazia(), dias: lojaDoAtalho('loja').dias, equipe: 1 },
  hoje: () => new Date('2026-12-10T12:00'), ir() {}, tela: { semana: 0, dia: 0 }, redesenhar() {},
  armazenamento: { lerSimulacao: () => null, gravarSimulacao() {} },
});

test('Simular rápido: equipe antes das pessoas, conta da semana e a falta do dia num <details>', () => {
  const desinstalar = instalarDom();
  try {
    document.body.append(...montar(ctxFalta()));
    const $ = (id) => document.getElementById(id);
    assert.equal(document.body.querySelector('label[for="sim-pessoas"]').textContent, 'Quantas pessoas precisam estar na loja ao mesmo tempo');
    assert.ok($('sim-equipe').compareDocumentPosition($('sim-pessoas')) === 4, 'equipe vem antes de pessoas');
    const conta = document.body.querySelector('#veredito p');
    assert.equal(conta.textContent, 'A loja pede 54h por semana; com 1 pessoa cabem 40h; faltam 14h.');
    assert.match(document.body.querySelector('#veredito .alerta').textContent, /faltam 14h por semana/);
    const faltas = document.body.querySelector('details.faltas');
    assert.match(faltas.querySelector('summary').textContent, /Falta gente das .*\S Ver por horário$/);
    assert.ok(faltas.querySelector('li'), 'a lista por horário fica dentro do details');
  } finally { desinstalar(); }
});
