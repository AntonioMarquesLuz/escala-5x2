import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, comLeitura, entradas, lojaTodosOsDias, lojaDoAtalho, pessoa, turno } from './apoio/fixtures.js';
import { CONFIG } from '../site/js/config.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { medirTurno, tocaNoite } from '../site/js/motor/tempo.js';
import { montarSemana } from '../site/js/motor/apresentacao.js';

// Tudo com COM_NOTURNO.
const semErro = (e, turnos, c = COM_NOTURNO) => assert.deepEqual(conferir(e, turnos, c).filter((a) => a.nivel === 'erro'), []);
test('14:00–23:00 vira 14:15–23:00: a entrada é a ponta encurtada, no quarto de hora', () => {
  const e = entradas(lojaTodosOsDias('14:00', '23:00'), [pessoa('p1')]), turnos = gerarEscala(e, COM_NOTURNO);
  semErro(e, turnos);
  for (const t of turnos) {
    assert.deepEqual([t.inicio, t.fim], [855, 1380]);
    assert.deepEqual([t.intervalo.inicio % 30, t.intervalo.fim % 30], [0, 0]);
    assert.equal(medirTurno(t, COM_NOTURNO).setimos, 3315);
  }
});
test('com a chave desligada, 14:00–23:00 continua virando 14:30–23:00', () => {
  const e = entradas(lojaTodosOsDias('14:00', '23:00'), [pessoa('p1')]);
  for (const t of gerarEscala(e, CONFIG)) assert.deepEqual([t.inicio, t.fim], [870, 1380]);
});
test('com convenção, o dia com hora noturna fica na grade e dentro de 8h24', () => {
  const e = entradas(lojaTodosOsDias('14:00', '23:00'), [pessoa('p1')], { convencao: true }), turnos = gerarEscala(e, COM_NOTURNO);
  semErro(e, turnos);
  for (const t of turnos) { assert.deepEqual([t.inicio, t.fim], [840, 1380]); assert.equal(medirTurno(t, COM_NOTURNO).setimos, 3420); }
});
test('farmácia 24 horas: quem não trabalha à noite nunca toca a noite', () => {
  const equipe = [1, 2, 3, 4, 5].map((n) => pessoa('p' + n, { naoTrabalhaNoite: n === 1 }));
  const e = entradas(lojaTodosOsDias('00:00', '00:00'), equipe), turnos = gerarEscala(e, COM_NOTURNO);
  semErro(e, turnos);
  assert.equal(turnos.filter((t) => t.pessoaId === 'p1').some((t) => tocaNoite(t, COM_NOTURNO)), false);
  assert.ok(turnos.some((t) => tocaNoite(t, COM_NOTURNO)), 'alguém cobre a noite');
});
test('turno que atravessa a meia-noite aparece e conta no dia em que começa', () => {
  const e = entradas(lojaTodosOsDias('18:00', '02:00'), [pessoa('p1'), pessoa('p2'), pessoa('p3', { naoPode: [2] })]);
  const turnos = gerarEscala(e, COM_NOTURNO); semErro(e, turnos);
  const domingo = turnos.find((t) => t.dia === 6 && t.fim > 1440); assert.ok(domingo);
  const s0 = montarSemana(e, turnos, 0, COM_NOTURNO), quem = e.equipe.findIndex((p) => p.id === domingo.pessoaId);
  assert.equal(s0.dias[6].linhas[quem].tipo, 'trabalho');                                    // está no domingo da semana 1
  assert.equal(turnos.some((t) => t.pessoaId === 'p3' && t.dia % 7 === 1 && t.fim > 1440), false);   // quarta é dia que p3 não pode
});
// §7.4: domingo 22:00 a segunda 06:00 conta inteiro na semana do domingo, na apresentação e na conferência.
test('turno de domingo 22:00–06:00 conta inteiro na semana do domingo', () => {
  const e = entradas(lojaTodosOsDias('22:00', '06:00'), [pessoa('p1')]);
  const domingo = turno('p1', 6, '22:00', '06:00', ['02:00', '03:00']);
  assert.equal(montarSemana(e, [domingo], 0, COM_NOTURNO).pessoas[0].trabalhoSetimos, 3360);
  assert.equal(montarSemana(e, [domingo], 1, COM_NOTURNO).pessoas[0].trabalhoSetimos, 0);
  // 40h de segunda a sexta e mais 8h no domingo: 48h na semana 1 passam do limite; a semana 2 fica vazia.
  const turnos = [0, 1, 2, 3, 4].map((d) => turno('p1', d, '08:00', '17:00', ['12:00', '13:00'])).concat(domingo);
  const semanas = conferir(e, turnos, COM_NOTURNO).filter((a) => a.regra === 'limite-semanal').map((a) => a.semana);
  assert.deepEqual(semanas, [0]);
});
for (const [chave, valor] of [['prorrogacao', false], ['descansoFolgaHoras', 0], ['maxDiasSeguidos', 0], ['intervaloPelaHoraConvertida', false]])
  test(`leitura ${chave} no outro estado: o gerador continua sem erro`, () => {
    const c = comLeitura(chave, valor);
    for (const loja of [lojaTodosOsDias('00:00', '00:00'), lojaDoAtalho('padaria')]) {
      const e = entradas(loja, [1, 2, 3, 4, 5].map((n) => pessoa('p' + n))); semErro(e, gerarEscala(e, c), c);
    }
  });
test('14:00–22:45 sai às 22:45: a saída também cai no quarto de hora', () => {
  const e = entradas(lojaTodosOsDias('14:00', '22:45'), [pessoa('p1')]), turnos = gerarEscala(e, COM_NOTURNO);
  semErro(e, turnos);
  for (const t of turnos) assert.deepEqual([t.inicio, t.fim], [840, 1365]);
});
// Saída no quarto de hora que só passa a meia hora inteira do limite do dia (e + 15 > fimMax): sem essa poda o
// candidato nem é medido e o almoço fica longe do meio do turno.
test('14:15–22:15: o quarto de hora do fim do dia entra na disputa e o almoço fica no meio do turno', () => {
  const e = entradas(lojaTodosOsDias('14:15', '22:15'), [pessoa('p1')]), turnos = gerarEscala(e, COM_NOTURNO);
  semErro(e, turnos);
  for (const t of turnos) assert.deepEqual([t.inicio, t.fim, t.intervalo.inicio, t.intervalo.fim], [870, 1335, 1050, 1110]);
});
