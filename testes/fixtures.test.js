import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../site/js/config.js';
import { lojaTodosOsDias, lojaDoAtalho, pessoa, entradas, COM_NOTURNO, comLeitura } from './apoio/fixtures.js';

test('lojaTodosOsDias: fecha <= abre vira dia seguinte; dias independentes', () => {
  const l = lojaTodosOsDias('08:00', '02:00', 2);
  assert.deepEqual([l.dias[0].abre, l.dias[0].fecha, l.dias[0].pessoas], [480, 1560, 2]);
  l.dias[0].picos.push({ inicio: 1, fim: 2, pessoas: 1 });
  assert.deepEqual(l.dias[1].picos, []);
  assert.equal(l.horarioPorDia, false);
});
test('lojaDoAtalho: dia nulo fica fechado', () => {
  const l = lojaDoAtalho('loja');
  assert.equal(l.horarioPorDia, true);
  assert.equal(l.dias[6].aberto, false);
  assert.deepEqual([l.dias[5].aberto, l.dias[5].abre, l.dias[5].fecha], [true, 480, 720]);
});
test('pessoa e entradas', () => {
  assert.deepEqual(pessoa('p1'), { id: 'p1', nome: 'p1', funcao: '', carga: 40, folgaPreferida: null,
    naoPode: [], naoTrabalhaNoite: false, foraDaEscala: false });
  const e = entradas(lojaTodosOsDias('08:00', '18:00'), [pessoa('p1')], { convencao: true });
  assert.deepEqual(e.opcoes, { primeiraSemana: '2026-12-14', domingoComercio: true, convencao: true });
});
test('configuração de referência e cópias', () => {
  assert.equal(CONFIG.noturno, false);
  assert.equal(COM_NOTURNO.noturno, true);
  const c = comLeitura('maxDiasSeguidos', 5);
  assert.equal(c.leituras.maxDiasSeguidos, 5);
  assert.equal(COM_NOTURNO.leituras.maxDiasSeguidos, 6);
  assert.equal(CONFIG.leituras.maxDiasSeguidos, 6);
});
