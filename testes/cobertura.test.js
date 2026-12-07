import test from 'node:test';
import assert from 'node:assert/strict';
import { demandaDoDia, calcularCobertura } from '../site/js/motor/cobertura.js';
import { lojaTodosOsDias, lojaDoAtalho, turno } from './apoio/fixtures.js';
import { almocosIguais } from '../site/js/dados/formato.js';

const alm = ['12:00', '13:00'];
test('uma pessoa das 8h às 17h numa segunda de 8h às 18h', () => {
  const c = calcularCobertura(lojaDoAtalho('loja'), [turno('p1', 0, '08:00', '17:00', alm)]);
  assert.deepEqual(c.dias[0], { dia: 0, pedidoMin: 600, cobertoMin: 480, faltaMin: 120,
    faltas: [{ inicio: 720, fim: 780, faltam: 1 }, { inicio: 1020, fim: 1080, faltam: 1 }] });
  assert.deepEqual(c.semanas[0], { pedidoMin: 3240, cobertoMin: 480, faltaMin: 2760 });
  assert.equal(c.faltaTotalMin, 4 * 3240 - 480);
});
test('faixa de pico', () => {
  const loja = lojaDoAtalho('loja'); loja.dias[0].picos = [{ inicio: 660, fim: 900, pessoas: 4 }];
  assert.equal(calcularCobertura(loja, []).dias[0].pedidoMin, 600 + 3 * 240);
});
test('fechamento do almoço não é falta; no sábado até 12h é ignorado', () => {
  const loja = lojaDoAtalho('loja'); loja.almocos = almocosIguais({ inicio: 720, fim: 780 }, 60);
  const c = calcularCobertura(loja, []);
  assert.equal(c.dias[0].pedidoMin, 540); assert.equal(c.dias[5].pedidoMin, 240);
});
test('dia de 8h24 conta os 24 minutos', () => {
  const c = calcularCobertura(lojaDoAtalho('loja'), [turno('p1', 0, '08:00', '17:24', alm)]);
  assert.equal(c.dias[0].cobertoMin, 504); assert.equal(c.dias[0].faltaMin, 96);
});
test('duas pessoas no mesmo horário não cobrem mais do que a loja pede', () => {
  const dois = [turno('p1', 0, '08:00', '17:00', alm), turno('p2', 0, '08:00', '17:00', alm)];
  assert.equal(calcularCobertura(lojaDoAtalho('loja'), dois).dias[0].cobertoMin, 480);
});
test('loja que fecha às 2h: a madrugada pertence ao dia da abertura', () => {
  const bar = lojaTodosOsDias('18:00', '02:00');
  assert.equal(calcularCobertura(bar, []).faltaTotalMin, 28 * 480);       // a madrugada antes do período não é cobrada
  const c = calcularCobertura(bar, [turno('p1', 1, '00:00', '04:00')]);   // começa na terça, cobre o fim do dia de segunda
  assert.equal(c.dias[0].cobertoMin, 120); assert.equal(c.dias[1].cobertoMin, 0);
});
test('escala vazia: 28 dias e 4 semanas; dia fechado zerado', () => {
  const c = calcularCobertura(lojaDoAtalho('loja'), []);
  assert.equal(c.dias.length, 28); assert.equal(c.semanas.length, 4);
  assert.deepEqual(c.dias[6], { dia: 6, pedidoMin: 0, cobertoMin: 0, faltaMin: 0, faltas: [] });
});
test('turno da véspera cobre os primeiros minutos da loja 24 horas', () => {
  const c = calcularCobertura(lojaTodosOsDias('00:00', '24:00'), [turno('p1', 0, '20:00', '02:00')]);
  assert.equal(c.dias[0].cobertoMin, 240);   // 20h–24h do dia 0
  assert.equal(c.dias[1].cobertoMin, 120);   // 0h–2h do dia 1
  assert.deepEqual(c.dias[1].faltas, [{ inicio: 120, fim: 1440, faltam: 1 }]);
});
test('demandaDoDia: pico e almoço, dia fechado, loja que passa da meia-noite', () => {
  const loja = lojaDoAtalho('loja'); loja.dias[0].picos = [{ inicio: 660, fim: 900, pessoas: 4 }];
  loja.almocos = almocosIguais({ inicio: 720, fim: 780 }, 60);
  assert.deepEqual(demandaDoDia(loja, 0), [
    { inicio: 480, fim: 660, pessoas: 1 }, { inicio: 660, fim: 720, pessoas: 4 },
    { inicio: 780, fim: 900, pessoas: 4 }, { inicio: 900, fim: 1080, pessoas: 1 }]);
  assert.deepEqual(demandaDoDia(loja, 6), []);
  assert.deepEqual(demandaDoDia(lojaTodosOsDias('18:00', '02:00', 2), 3), [{ inicio: 1080, fim: 1560, pessoas: 2 }]);
});
test('a demanda tira o fechamento só no dia dele', () => {
  const loja = lojaDoAtalho('mercadinho', 2);
  loja.almocos[5] = { fechaAlmoco: null, almocoRevezamento: 120 }; loja.almocos[6] = { fechaAlmoco: null, almocoRevezamento: 120 };
  loja.almocos[2] = { fechaAlmoco: { inicio: 720, fim: 810 }, almocoRevezamento: 60 };
  assert.deepEqual(demandaDoDia(loja, 2), [{ inicio: 420, fim: 720, pessoas: 2 }, { inicio: 810, fim: 1260, pessoas: 2 }]);
  assert.deepEqual(demandaDoDia(loja, 1), [{ inicio: 420, fim: 1260, pessoas: 2 }]);
});
test('dia aberto com fecha antes de abre, ou igual, não pede ninguém e não lança', () => {
  for (const fecha of [780, 720]) {
    const loja = lojaDoAtalho('loja'); Object.assign(loja.dias[5], { abre: 780, fecha });
    assert.deepEqual(demandaDoDia(loja, 5), []);
    const c = calcularCobertura(loja, []);
    assert.deepEqual(c.dias[5], { dia: 5, pedidoMin: 0, cobertoMin: 0, faltaMin: 0, faltas: [] });
  }
});
