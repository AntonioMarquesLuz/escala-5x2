import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { COM_NOTURNO, entradas, pessoa, lojaTodosOsDias, lojaDoAtalho, jornadaDeCiclo, jornada12x36 } from './apoio/fixtures.js';
import { CONFIG } from '../site/js/config.js';
import { converter, validarDados } from '../site/js/dados/formato.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { turnosProntos } from '../site/js/motor/fixos.js';

const { casos } = JSON.parse(readFileSync(new URL('./apoio/escalas-antes-das-jornadas.json', import.meta.url), 'utf8'));
const sha = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

// Equipe `ids`; quem está em `rodizios` (id → rodízio) fica na jornada de ciclo 'j9'.
function comCiclo(loja, ids, ciclo, rodizios, { opcoes = {}, jornada = {}, extras = {} } = {}) {
  const e = entradas(loja, ids.map((id) => pessoa(id, extras[id])), opcoes);
  e.jornadas.push(jornadaDeCiclo('j9', ciclo, jornada));
  e.loja.inicioDoCiclo = '2026-12-14';
  for (const p of e.equipe) if (p.id in rodizios) p.jornadas = [{ desde: null, jornadaId: 'j9', rodizio: rodizios[p.id] }];
  return e;
}
const dias = (turnos, id) => turnos.filter((t) => t.pessoaId === id).map((t) => t.dia);
const de = (turnos, id) => turnos.filter((t) => t.pessoaId === id);
const achadosDe = (achados, id) => achados.filter((a) => a.pessoaId === id);

test('jornada de ciclo que ninguém usa não muda nenhuma escala de referência', () => {
  assert.ok(casos.length >= 27);
  for (const caso of casos) {
    const cfg = caso.config === 'noturno' ? COM_NOTURNO : CONFIG;
    const v = validarDados(converter(caso.dados).dados).dados;
    v.jornadas.push(jornadaDeCiclo('j99', [[5, 6]]));
    v.loja.inicioDoCiclo = '2026-12-14';
    assert.equal(validarDados(v).ok, true, caso.nome);
    const turnos = gerarEscala(v, cfg);
    assert.equal(sha(turnos), caso.turnos, caso.nome);
    assert.equal(sha(conferir(v, turnos, cfg)), caso.achados, caso.nome);
  }
});

test('turnos prontos entram como estão, e a melhoria não mexe neles', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '20:00', 2), ['p1', 'p2', 'p3', 'p4'], [[5, 6]], { p1: 0 }, { opcoes: { domingoComercio: false } });
  assert.deepEqual(de(gerarEscala(e), 'p1'), de(turnosProntos(e), 'p1'));
});

test('o livre cobre o que o fixo não cobre', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '20:00', 1), ['p1', 'p2'], [[5, 6]], { p1: 0 }, { opcoes: { domingoComercio: false } });
  const turnos = gerarEscala(e);
  const p2 = de(turnos, 'p2'), diasP1 = new Set(dias(turnos, 'p1'));
  for (const d of [5, 6, 12, 13, 19, 20, 26, 27]) assert.ok(p2.some((t) => t.dia === d), `p2 no dia ${d}`);
  for (const t of p2.filter((x) => diasP1.has(x.dia))) assert.equal(t.fim, 1200, `fim de p2 no dia ${t.dia}`);
});

test('ciclo que fere a regra do domingo: os turnos entram e a conferência acusa', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), ['p1', 'p2', 'p3'], [[0, 1]], { p1: 0 });
  const turnos = gerarEscala(e);
  for (const d of [6, 13, 20, 27]) assert.ok(dias(turnos, 'p1').includes(d), `domingo ${d}`);
  assert.ok(conferir(e, turnos).some((a) => a.nivel === 'erro' && a.regra === 'domingo-comercio' && a.pessoaId === 'p1'));
});

test('ciclo que põe trabalho no dia em que a pessoa não pode: dia-indisponivel', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), ['p1', 'p2', 'p3'], [[5, 6]], { p1: 0 }, { extras: { p1: { naoPode: [2] } } });
  const turnos = gerarEscala(e);
  assert.ok(conferir(e, turnos).some((a) => a.regra === 'dia-indisponivel' && a.pessoaId === 'p1' && a.dia === 2));
});

test('loja fechada no dia do ciclo e fixo abaixo do máximo: sem erro', () => {
  for (const jornada of [{}, { fim: 720 }]) {
    const e = comCiclo(lojaDoAtalho('loja'), ['p1', 'p2', 'p3'], [[0, 1]], { p1: 0 }, { jornada });
    const turnos = gerarEscala(e);
    assert.ok(dias(turnos, 'p1').every((d) => d % 7 !== 6));
    const achados = achadosDe(conferir(e, turnos), 'p1');
    assert.deepEqual(achados.filter((a) => a.nivel === 'erro'), []);
    if (jornada.fim) assert.ok(achados.some((a) => a.regra === 'carga-nao-preenchida'));
  }
});

test('folga preferida não é cobrada em semana de ciclo', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), ['p1', 'p2', 'p3'], [[5, 6]], { p1: 0 }, { extras: { p1: { folgaPreferida: 2 } } });
  const turnos = gerarEscala(e);
  assert.equal(conferir(e, turnos).some((a) => a.regra === 'folga-preferida' && a.pessoaId === 'p1'), false);
});

test('troca para o ciclo na semana 3', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), ['p1', 'p2', 'p3'], [[5, 6]], {});
  e.equipe[0].jornadas = [{ desde: null, jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j9', rodizio: 0 }];
  const turnos = de(gerarEscala(e), 'p1');
  assert.deepEqual(turnos.filter((t) => t.dia >= 14), de(turnosProntos(e), 'p1'));
  assert.ok(turnos.some((t) => t.dia < 14));
});

test('todos com ciclo: o gerador devolve só os prontos', () => {
  const e = comCiclo(lojaTodosOsDias('08:00', '18:00'), ['p1', 'p2'], [[5, 6], [2, 6]], { p1: 0, p2: 1 });
  assert.deepEqual(gerarEscala(e), turnosProntos(e));
});

test('12x36: os plantões entram prontos e o livre cobre o resto', () => {
  const e = entradas(lojaTodosOsDias('07:00', '19:00'), [pessoa('p1'), pessoa('p2'), pessoa('p3')]);
  e.jornadas.push(jornada12x36('j9'));
  e.loja.inicioDoCiclo = '2026-12-14';
  e.equipe[0].jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 0 }];
  e.equipe[1].jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 1 }];
  const turnos = gerarEscala(e), prontos = turnosProntos(e);
  assert.equal(de(prontos, 'p1').length, 14);
  for (const id of ['p1', 'p2']) assert.deepEqual(de(turnos, id), de(prontos, id), id);
  assert.ok(de(turnos, 'p3').length > 0);
});
