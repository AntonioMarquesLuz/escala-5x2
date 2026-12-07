import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { COM_NOTURNO } from './apoio/fixtures.js';
import { CONFIG } from '../site/js/config.js';
import { converter, escalaDesatualizada, validarDados } from '../site/js/dados/formato.js';
import { jornadaPadrao } from '../site/js/dados/jornadas.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';

// Escalas geradas antes das jornadas (formato 2), com o hash dos turnos e da conferência.
const { casos } = JSON.parse(readFileSync(new URL('./apoio/escalas-antes-das-jornadas.json', import.meta.url), 'utf8'));
const caso = (nome) => structuredClone(casos.find((c) => c.nome === nome));
const sha = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const abrir = (dados) => {
  const r = converter(dados);
  assert.equal(r.ok, true);
  const v = validarDados(r.dados);
  assert.equal(v.ok, true);
  return v.dados;
};

test('a escala de dados convertidos é a mesma de antes, em todos os casos de referência', () => {
  assert.ok(casos.length >= 27);
  for (const c of casos) {
    const cfg = c.config === 'noturno' ? COM_NOTURNO : CONFIG;
    const dados = abrir(c.dados), turnos = gerarEscala(dados, cfg);
    assert.equal(sha(turnos), c.turnos, c.nome);
    assert.equal(sha(conferir(dados, turnos, cfg)), c.achados, c.nome);
  }
});

test('conversor: uma jornada por carga, a de 40 h é a Jornada padrão e vem primeiro', () => {
  const d = abrir(caso('cargas-20-40-40').dados);
  assert.deepEqual(d.jornadas, [{ id: 'j1', nome: 'Jornada padrão', tipo: '5x2', semanalH: 40, ciclo: null, horario: null, horarioPorDia: false },
    { id: 'j2', nome: '5x2 (20h)', tipo: '5x2', semanalH: 20, ciclo: null, horario: null, horarioPorDia: false }]);
  assert.deepEqual(d.equipe[0].jornadas, [{ desde: null, jornadaId: 'j2', rodizio: 0 }]);
  assert.deepEqual(d.equipe[1].jornadas, [{ desde: null, jornadaId: 'j1', rodizio: 0 }]);
  assert.equal('carga' in d.equipe[0], false);
  // as demais em ordem crescente de horas
  assert.deepEqual(abrir(caso('cargas-30-20-30-40-convencao').dados).jornadas.map((j) => [j.id, j.semanalH]), [['j1', 40], ['j2', 20], ['j3', 30]]);
});

test('conversor: sem ninguém de 40 h não cria a Jornada padrão; equipe vazia ganha só ela', () => {
  assert.deepEqual(abrir(caso('todos-30h').dados).jornadas, [{ id: 'j1', nome: '5x2 (30h)', tipo: '5x2', semanalH: 30, ciclo: null, horario: null, horarioPorDia: false }]);
  const vazia = caso('cargas-20-40-40').dados;
  vazia.equipe = []; vazia.escala = null;
  assert.deepEqual(abrir(vazia).jornadas, [jornadaPadrao()]);
});

test('conversor: escala em dia continua em dia, com o ajuste manual; desatualizada continua desatualizada', () => {
  const c = caso('com-escala-ajustada');
  assert.equal(c.dados.escala.turnos[0].manual, true);
  const d = abrir(c.dados);
  assert.equal(escalaDesatualizada(d), false);
  assert.deepEqual(d.escala.turnos, c.dados.escala.turnos);
  assert.equal(d.escala.ajustada, true);
  c.dados.escala.entradas = 'x';
  assert.equal(escalaDesatualizada(abrir(c.dados)), true);
});

test('conversor: não muda o objeto recebido', () => {
  const c = caso('cargas-20-40-40'), antes = structuredClone(c.dados);
  converter(c.dados);
  assert.deepEqual(c.dados, antes);
});
