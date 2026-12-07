import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { montar } from '../site/js/tela/passo-jornadas.js';

let desinstalar, ctx;
const $ = (id) => document.getElementById(id);
const montarDe = (c) => document.body.replaceChildren(...montar(c));
const clicar = (id) => $(id).dispatch('click');
const digitar = (id, v) => { $(id).value = v; $(id).dispatch('change'); };

beforeEach(() => {
  desinstalar = instalarDom();
  ctx = {
    dados: dadosComEscala(), config: COM_NOTURNO, hoje: () => new Date('2026-12-10T12:00'), rota: '#/jornadas',
    ir(r) { ctx.rota = r; },
    mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; },
  };
  montarDe(ctx);
});
afterEach(() => desinstalar());

test('o cartão mostra nome, tipo, horas e quantas pessoas usam', () => {
  const t = $('cabecalho-jornada-j1').textContent;
  assert.match(t, /Jornada padrão/);
  assert.match(t, /5x2 · 40h por semana · 2 pessoas/);
});

test('Excluir: desabilitado na jornada em uso; habilitado na que ninguém usa', async () => {
  assert.ok($('excluir-jornada-j1').hasAttribute('disabled'));
  clicar('incluir-jornada');
  assert.equal(ctx.dados.jornadas.length, 2);
  montarDe(ctx);
  assert.ok(!$('excluir-jornada-j2').hasAttribute('disabled'));
  clicar('excluir-jornada-j2');
  document.body.querySelector('dialog.confirmacao button.destrutivo').dispatch('click');
  await new Promise(setImmediate);
  assert.deepEqual(ctx.dados.jornadas.map((j) => j.id), ['j1']);
});

test('horas: 37,5 grava; 43 e abc voltam ao guardado com erro', () => {
  digitar('jornada-horas-j1', '37,5');
  assert.equal(ctx.dados.jornadas[0].semanalH, 37.5);
  assert.equal($('jornada-horas-j1').value, '37,5');
  for (const ruim of ['43', 'abc']) {
    digitar('jornada-horas-j1', ruim);
    assert.equal(ctx.dados.jornadas[0].semanalH, 37.5);
    assert.equal($('jornada-horas-j1').value, '37,5');
    assert.notEqual($('jornada-horas-j1-erro').textContent, '');
  }
});

test('42 h sem convenção mostra o aviso do acordo, sem impedir salvar', () => {
  digitar('jornada-horas-j1', '42');
  assert.equal(ctx.dados.jornadas[0].semanalH, 42);
  assert.ok($('avisos-jornada-j1').textContent.includes(COM_NOTURNO.textos.semAcordo));
});

test('Duplicar cria a cópia', () => {
  clicar('duplicar-jornada-j1');
  assert.deepEqual(ctx.dados.jornadas[1], { id: 'j2', nome: 'Jornada padrão (cópia)', tipo: '5x2', semanalH: 40, ciclo: null, horario: null, horarioPorDia: false });
});

test('quatro passos, Jornadas em segundo', () => {
  const links = document.body.querySelectorAll('nav.indicador-passos a');
  assert.deepEqual(links.map((a) => a.textContent), ['1. Loja', '2. Jornadas', '3. Equipe', '4. Escala']);
  assert.equal(links[1].getAttribute('aria-current'), 'step');
});
