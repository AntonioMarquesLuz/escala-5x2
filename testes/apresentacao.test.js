import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarSemana } from '../site/js/motor/apresentacao.js';
import { medirTurno, formatarTrabalho } from '../site/js/motor/tempo.js';
import { COM_NOTURNO, lojaTodosOsDias, pessoa, entradas, turno, escalaFeitaAMao } from './apoio/fixtures.js';

const { entradas: e, turnos } = escalaFeitaAMao('07:00', '21:00');
const s0 = montarSemana(e, turnos, 0), s1 = montarSemana(e, turnos, 1);

test('segunda da semana 1', () => {
  const seg = s0.dias[0];
  assert.equal(s0.periodo.inicio, '14/12'); assert.equal(s0.periodo.fim, '20/12');
  assert.deepEqual(seg.linhas.map((l) => l.tipo), ['folga', 'trabalho', 'trabalho']);
  assert.equal(seg.linhas[2].horario, '07:00–16:00'); assert.equal(seg.linhas[2].almoco, 'almoço 12:00–13:00');
  assert.equal(seg.trabalhando, 2); assert.deepEqual(seg.abre, ['p3']); assert.deepEqual(seg.fecha, ['p2']);
});
test('sábado com 58 horas livres aparece como "sem turno"', () => assert.equal(s0.dias[5].linhas[2].tipo, 'sem-turno'));
test('domingos de folga no período', () => assert.deepEqual(s0.pessoas.map((p) => p.domingosDeFolga), [2, 1, 1]));
test('semana 2: uma hora descoberta na terça e feriado na sexta', () => {
  assert.equal(s1.resumo.pedidoMin, 7 * 840); assert.equal(s1.resumo.faltaMin, 60);
  assert.equal(s1.resumo.frase, 'falta pequena: 1h por semana');
  assert.deepEqual(s1.dias[1].faltas, [{ inicio: 420, fim: 480, faltam: 1 }]);
  assert.equal(s1.dias[4].feriado, true);
});
test('dia com hora noturna mostra a conta', () => {
  const noite = entradas(lojaTodosOsDias('00:00', '00:00'), [pessoa('p1')]);
  const dias = [0, 1, 2, 3, 4].map((d) => turno('p1', d, '18:00', '02:00', ['21:00', '22:00']));
  const m = montarSemana(noite, dias, 0, COM_NOTURNO);
  assert.equal(m.dias[0].linhas[0].conta, '7h de relógio = 7h34min17s de trabalho (hora noturna)');
  assert.equal(m.pessoas[0].linhaNoturna, '15h diurnas + 20h noturnas × 8/7 = 37h51min26s');
  const cheia = montarSemana(noite, [turno('p1', 0, '22:00', '06:00', ['02:00', '03:00'])], 0, COM_NOTURNO);
  assert.equal(cheia.dias[0].linhas[0].conta, '7h de relógio = 8h de trabalho (hora noturna)');
});
test('quem está fora da escala some, e o turno dele não conta', () => {
  const fora = structuredClone(e); fora.equipe[2].foraDaEscala = true;
  const m = montarSemana(fora, turnos, 0);
  assert.deepEqual(m.dias[0].linhas.map((l) => l.pessoaId), ['p1', 'p2']);
  assert.deepEqual(m.pessoas.map((p) => p.pessoaId), ['p1', 'p2']);
  assert.equal(m.dias[0].trabalhando, 1); assert.deepEqual(m.dias[0].abre, []);
  assert.ok(m.dias[0].faltas.length > 0);
  const semEla = turnos.filter((t) => t.pessoaId !== 'p3');
  assert.deepEqual(m.dias[0].faltas, montarSemana(fora, semEla, 0).dias[0].faltas);
});
test('dia fechado: abre e fecha vazios', () => {
  const l = lojaTodosOsDias('07:00', '21:00'); l.dias[2].aberto = false;
  const m = montarSemana(entradas(l, [pessoa('p1')]), [turno('p1', 2, '07:00', '16:00')], 0);
  assert.deepEqual(m.dias[2].abre, []); assert.deepEqual(m.dias[2].fecha, []);
});
test('turno diurno sem intervalo: conta e almoço nulos', () => {
  const m = montarSemana(entradas(lojaTodosOsDias('07:00', '21:00'), [pessoa('p1')]), [turno('p1', 0, '07:00', '11:00')], 0);
  const l = m.dias[0].linhas[0];
  assert.equal(l.tipo, 'trabalho'); assert.equal(l.conta, null); assert.equal(l.almoco, null); assert.equal(l.horario, '07:00–11:00');
});
test('dia aberto com fecha antes de abre: a semana monta sem lançar', () => {
  const l = lojaTodosOsDias('07:00', '21:00'); Object.assign(l.dias[5], { abre: 780, fecha: 720 });
  const m = montarSemana(entradas(l, [pessoa('p1')]), [turno('p1', 0, '07:00', '16:00')], 0);
  assert.deepEqual(m.dias[5].faltas, []);
});
test('linha.horas: horas de trabalho do dia; noturno converte; folga é nula', () => {
  const m = montarSemana(entradas(lojaTodosOsDias('07:00', '21:00'), [pessoa('p1')]), [turno('p1', 0, '08:00', '17:00', ['12:00', '13:00'])], 0);
  assert.equal(m.dias[0].linhas[0].horas, '8h'); assert.equal(m.dias[1].linhas[0].horas, null);
  const noite = entradas(lojaTodosOsDias('00:00', '00:00'), [pessoa('p1')]);
  const t = turno('p1', 0, '22:00', '05:00', ['02:00', '03:00']);
  const n = montarSemana(noite, [t], 0, COM_NOTURNO).dias[0].linhas[0];
  assert.equal(n.horas, formatarTrabalho(medirTurno(t, COM_NOTURNO).setimos)); assert.notEqual(n.horas, '6h');
});
