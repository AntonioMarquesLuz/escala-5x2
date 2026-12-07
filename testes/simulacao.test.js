import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lojaDoAtalho, dadosComEscala } from './apoio/fixtures.js';
import { almocosIguais, dadosVazios } from '../site/js/dados/formato.js';
import {
  simulacaoVazia, validarSimulacao, entradasDaSimulacao, simular, levarParaALoja, simulacaoDe,
} from '../site/js/dados/simulacao.js';
import { jornadaPadrao } from '../site/js/dados/jornadas.js';

const hoje = new Date(2026, 11, 14, 22, 30);
const sim = (id, equipe) => ({ ...simulacaoVazia(), dias: lojaDoAtalho(id).dias, pessoas: 1, equipe });
test('a simulação usa os padrões da spec', () => {
  const e = entradasDaSimulacao(sim('escritorio', 2), hoje);
  assert.deepEqual(e.equipe.map((p) => p.nome), ['Pessoa 1', 'Pessoa 2']);
  assert.deepEqual(e.jornadas, [jornadaPadrao()]);
  assert.ok(e.equipe.every((p) => p.jornadas[0].jornadaId === 'j1'));
  assert.deepEqual(e.opcoes, { primeiraSemana: '2026-12-14', domingoComercio: true, convencao: false });
  assert.ok(e.loja.almocos.every((a) => a.almocoRevezamento === 60));
});
test('escritório com 2 pessoas cobre o horário', () => assert.equal(simular(sim('escritorio', 2), hoje).frase, 'sua equipe cobre o horário'));
test('loja com 1 pessoa: falta, com a frase de decisão', () => {
  const r = simular(sim('loja', 1), hoje);
  assert.ok(r.faltaMinPorSemana >= 14 * 60); assert.match(r.frase, /^faltam \S+ por semana: equivale a uma pessoa de meio período$/);
});
test('a simulação devolve o que a loja pede e o que cabe, por semana', () => {
  const r = simular(sim('loja', 1), hoje);
  assert.ok(r.pedidoMinPorSemana > 0);
  assert.equal(r.pedidoMinPorSemana - r.cobertoMinPorSemana, r.faltaMinPorSemana);
  for (const x of [r.pedidoMinPorSemana, r.cobertoMinPorSemana, r.faltaMinPorSemana]) assert.ok(Number.isInteger(x));
});
test('equipe acima de 30 é recusada', () => assert.deepEqual(validarSimulacao(sim('loja', 31)), ['equipe-acima-do-limite']));
test('leva o horário para a loja vazia e não toca em loja salva', () => {
  assert.equal(levarParaALoja(dadosVazios(), sim('padaria', 3)).loja.dias[0].abre, 360);
  const salva = dadosComEscala(); assert.deepEqual(levarParaALoja(salva, sim('padaria', 3)).loja, salva.loja);
});

test('levar para a loja põe o fechamento da simulação nos 7 dias', () => {
  const fechamento = { inicio: 720, fim: 780 };
  assert.deepEqual(levarParaALoja(dadosVazios(), { ...sim('padaria', 2), fechaAlmoco: fechamento }).loja.almocos, almocosIguais(fechamento, 60));
  assert.deepEqual(simulacaoDe({ ...simulacaoVazia(), fechaAlmoco: fechamento }).fechaAlmoco, fechamento);
});

test('simulação vazia não tem dia aberto', () => assert.deepEqual(validarSimulacao(simulacaoVazia()), ['nenhum-dia-aberto']));
test('levar uma simulação vazia não muda nada', () => assert.deepEqual(levarParaALoja(dadosVazios(), simulacaoVazia()), dadosVazios()));
test('levarParaALoja não muda os dados recebidos', () => {
  const d = dadosVazios(), antes = structuredClone(d);
  const novo = levarParaALoja(d, { ...sim('padaria', 3), pessoas: 2 });
  assert.deepEqual(d, antes);
  assert.equal(novo.loja.dias[0].pessoas, 2);
});
test('simulacaoDe devolve a simulação vazia para qualquer coisa estranha', () => {
  for (const x of [null, 'x', {}, { ...simulacaoVazia(), dias: [] }, { ...simulacaoVazia(), pessoas: 0 },
    { ...simulacaoVazia(), equipe: 2.5 }, { ...simulacaoVazia(), fechaAlmoco: 'x' }])
    assert.deepEqual(simulacaoDe(x), simulacaoVazia());
});
test('simulacaoDe guarda o que foi salvo, mesmo fora das 5h às 22h', () => {
  const s = { ...sim('restaurante', 31), fechaAlmoco: { inicio: 720, fim: 780 } };
  assert.deepEqual(simulacaoDe(JSON.parse(JSON.stringify(s))), s);
});
test('entradasDaSimulacao não compartilha nada com a simulação', () => {
  const s = { ...sim('padaria', 2), fechaAlmoco: { inicio: 720, fim: 780 } }, antes = structuredClone(s);
  const e = entradasDaSimulacao(s, hoje);
  e.loja.dias[0].abre = 0; e.loja.dias[0].picos.push(1); e.loja.almocos[0].fechaAlmoco.inicio = 0; e.equipe[0].nome = 'x';
  assert.deepEqual(s, antes);
});
test('simulacaoDe com mais de 30 pessoas simultâneas dá a simulação vazia', () =>
  assert.deepEqual(simulacaoDe({ ...sim('loja', 2), pessoas: 31 }), simulacaoVazia()));
test('levarParaALoja deixa os dados como estão quando o horário tem erro', () => {
  const dias = sim('padaria', 3).dias.map((d) => ({ ...d, fecha: d.abre }));
  const d = dadosVazios();
  assert.deepEqual(levarParaALoja(d, { ...sim('padaria', 3), dias }), dadosVazios());
});
