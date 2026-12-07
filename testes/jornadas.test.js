import './apoio/fixtures.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../site/js/config.js';
import { ehSegunda } from '../site/js/motor/calendario.js';
import { jornadaNaSemana, periodoEm, segundaDaSemana } from '../site/js/motor/jornadas.js';
import {
  avisosDaJornada, duplicarJornada, excluirJornada, jornadaPadrao, lerHoras, novaJornada, pessoasNaJornada,
  podeExcluirJornada, podeIncluirJornada, regrasDaJornada, removerTroca, trocarJornada, validarJornada,
} from '../site/js/dados/jornadas.js';

const per = (desde, jornadaId) => ({ desde, jornadaId, rodizio: 0 });
const j1 = jornadaPadrao();
const mk = (id, h) => ({ id, nome: id, tipo: '5x2', semanalH: h });
const j2 = mk('j2', 20), j3 = mk('j3', 30);
const p = () => ({ jornadas: [per(null, 'j1'), per('2026-12-28', 'j2'), per('2027-01-04', 'j3')] });

test('periodoEm: o último período que começou até a segunda', () => {
  const q = p();
  assert.equal(periodoEm(q, '2026-12-07').jornadaId, 'j1');
  assert.equal(periodoEm(q, '2026-12-21').jornadaId, 'j1');
  assert.equal(periodoEm(q, '2026-12-28').jornadaId, 'j2');
  assert.equal(periodoEm(q, '2027-01-11').jornadaId, 'j3');
  assert.equal(periodoEm(q, null).jornadaId, 'j1');
});

test('jornadaNaSemana: cada semana com a sua; sem semana escolhida vale a primeira', () => {
  const e = { opcoes: { primeiraSemana: '2026-12-14' }, jornadas: [j1, j2, j3] };
  const ids = (ent, q) => [0, 1, 2, 3].map((s) => jornadaNaSemana(ent, q, s).jornada.id);
  assert.deepEqual(ids(e, p()), ['j1', 'j1', 'j2', 'j3']);
  assert.deepEqual(jornadaNaSemana(e, p(), 2), { jornada: j2, rodizio: 0, desde: '2026-12-28' });
  assert.deepEqual(ids({ ...e, opcoes: { primeiraSemana: '' } }, p()), ['j1', 'j1', 'j1', 'j1']);
  const depois = { jornadas: [per(null, 'j1'), per('2027-01-18', 'j2')] };
  assert.deepEqual(ids(e, depois), ['j1', 'j1', 'j1', 'j1']);
  assert.equal(segundaDaSemana('2026-12-14', 3), '2027-01-04');
  assert.equal(segundaDaSemana('', 0), null);
});

test('jornada inexistente lança', () => {
  assert.throws(() => jornadaNaSemana({ opcoes: { primeiraSemana: '2026-12-14' }, jornadas: [] }, p(), 0));
});

test('ehSegunda', () => {
  assert.equal(ehSegunda('2026-12-14'), true);
  for (const x of ['2026-12-15', '2026-02-30', '14/12/2026', '', null]) assert.equal(ehSegunda(x), false, String(x));
});

test('lerHoras: meia hora entre 4 e 42', () => {
  for (const [t, n] of [['37,5', 37.5], ['37.5', 37.5], ['42', 42], ['4', 4], [' 20 ', 20]]) assert.equal(lerHoras(t), n, t);
  for (const t of ['3,5', '42,5', '40.25', 'abc', '', '4e1']) assert.equal(lerHoras(t), null, t);
});

test('nova, duplicada e validada', () => {
  assert.deepEqual(novaJornada([j1]), { id: 'j2', nome: 'Jornada 2', tipo: '5x2', semanalH: 40 });
  assert.equal(novaJornada([j1, mk('j7', 30)]).id, 'j8');
  assert.deepEqual(duplicarJornada([j1], 'j1'), { id: 'j2', nome: 'Jornada padrão (cópia)', tipo: '5x2', semanalH: 40 });
  assert.deepEqual(validarJornada({ ...j1, nome: '  ', semanalH: 43 }), ['nome-vazio', 'semanal-fora']);
  assert.deepEqual(validarJornada({ ...j1, semanalH: 37.5 }), []);
});

test('excluir: nunca a única, nunca a usada, nem só no histórico ou por quem está fora', () => {
  const j4 = mk('j4', 25), jornadas = [j1, j2, j3, j4];
  const equipe = [
    { id: 'p1', jornadas: [per(null, 'j1')] },
    { id: 'p2', foraDaEscala: true, jornadas: [per(null, 'j2')] },
    { id: 'p3', jornadas: [per(null, 'j1'), per('2026-12-28', 'j3')] },
  ];
  for (const id of ['j1', 'j2', 'j3']) assert.equal(podeExcluirJornada(jornadas, equipe, id), false, id);
  assert.equal(podeExcluirJornada(jornadas, equipe, 'j4'), true);
  assert.equal(pessoasNaJornada(equipe, 'j3'), 1);
  const d = { jornadas: [...jornadas], equipe };
  assert.equal(excluirJornada(d, 'j1'), false);
  assert.equal(d.jornadas.length, 4);
  assert.equal(excluirJornada(d, 'j4'), true);
  assert.deepEqual(d.jornadas.map((j) => j.id), ['j1', 'j2', 'j3']);
  assert.equal(podeExcluirJornada([j1], [], 'j1'), false);
  assert.equal(podeIncluirJornada(Array(30).fill(j1)), false);
  assert.equal(podeIncluirJornada(Array(29).fill(j1)), true);
});

test('troca de jornada: só em segunda, ordenada, mesma data substitui, a primeira fica', () => {
  const q = { jornadas: [per(null, 'j1')] };
  assert.equal(trocarJornada(q, '2026-12-29', 'j2'), 'troca-fora-da-segunda');
  assert.deepEqual(q.jornadas, [per(null, 'j1')]);
  assert.equal(trocarJornada(q, '2027-01-04', 'j3'), null);
  trocarJornada(q, '2026-12-28', 'j2');
  assert.deepEqual(q.jornadas.map((x) => x.desde), [null, '2026-12-28', '2027-01-04']);
  trocarJornada(q, '2026-12-28', 'j1');
  assert.deepEqual(q.jornadas.map((x) => x.jornadaId), ['j1', 'j1', 'j3']);
  assert.ok(q.jornadas.every((x) => x.rodizio === 0));
  removerTroca(q, 0);
  assert.equal(q.jornadas.length, 3);
  removerTroca(q, 1);
  assert.deepEqual(q.jornadas.map((x) => x.desde), [null, '2027-01-04']);
});

test('aviso da convenção: só na jornada de 40 h exatas e só com a convenção marcada', () => {
  const aviso = 'com a convenção coletiva marcada no passo Escala, esta jornada vai a 42h por semana (8h24 por dia) até 15/12/2027';
  assert.deepEqual(avisosDaJornada(j1, { convencao: true }), [aviso]);
  assert.deepEqual(avisosDaJornada(j1, { convencao: false }), []);
  assert.deepEqual(avisosDaJornada({ ...j1, semanalH: 30 }, { convencao: true }), []);
});

test('avisos: 42 h sem convenção e acima do limite depois da virada', () => {
  const depois = 'a partir de 16/12/2027 a lei permite 40h por semana; nessas semanas a escala dá no máximo 40h';
  const j42 = { ...j1, semanalH: 42 };
  assert.deepEqual(avisosDaJornada(j42, { convencao: false }), [CONFIG.textos.semAcordo, depois]);
  assert.deepEqual(avisosDaJornada(j42, { convencao: true }), [depois]);
  assert.deepEqual(avisosDaJornada(j1, { convencao: false }), []);
});

test('regras da jornada 5x2 com os números da configuração', () => {
  assert.deepEqual(regrasDaJornada({ ...j1, semanalH: 37.5 }), [
    'Máximo de 37h30 por semana: a escala pode dar menos para cobrir a loja, nunca mais',
    'Limite da lei: 42h por semana até 15/12/2027; 40h a partir de 16/12/2027',
    'Até 8h por dia; 8h24 com a opção da convenção coletiva, em jornada de 40h ou mais',
    '2 folgas por semana, no mínimo',
    '11h de descanso entre um dia de trabalho e o seguinte',
  ]);
});
