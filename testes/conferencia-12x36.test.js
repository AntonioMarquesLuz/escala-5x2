import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, entradas, pessoa, lojaTodosOsDias, jornada12x36 } from './apoio/fixtures.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { montarSemana } from '../site/js/motor/apresentacao.js';

// p1 no rodízio A e p2 no B da jornada 12x36 'j9'; p3 na jornada padrão.
function com12x36(loja = lojaTodosOsDias('07:00', '19:00'), opcoesDaJornada = {}) {
  const e = entradas(loja, [pessoa('p1'), pessoa('p2'), pessoa('p3')]);
  e.jornadas.push(jornada12x36('j9', opcoesDaJornada));
  e.loja.inicioDoCiclo = '2026-12-14';
  e.equipe[0].jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 0 }];
  e.equipe[1].jornadas = [{ desde: null, jornadaId: 'j9', rodizio: 1 }];
  return e;
}
const daPessoa = (e, turnos, id, regra, config) =>
  conferir(e, turnos, config).filter((a) => a.pessoaId === id && a.regra === regra);
const REGRAS_DO_5X2 = ['limite-diario', 'limite-semanal', 'repouso-semanal', 'acima-da-carga', 'carga-nao-preenchida',
  'descanso-11h', 'dias-seguidos', 'domingo-comercio'];

test('escala 12x36 gerada não tem erro, e as regras do 5x2 não aparecem', () => {
  const e = com12x36(), turnos = gerarEscala(e);
  const achados = conferir(e, turnos);
  assert.deepEqual(achados.filter((a) => a.nivel === 'erro'), []);
  // a semana 0 de p1 tem 4 plantões: 44 h, acima das 42 h do 5x2
  assert.equal(turnos.filter((t) => t.pessoaId === 'p1' && t.dia < 7).length, 4);
  for (const id of ['p1', 'p2']) {
    assert.deepEqual(achados.filter((a) => a.pessoaId === id && REGRAS_DO_5X2.includes(a.regra)), [], id);
  }
});

test('plantão de mais de 12 h de relógio é erro', () => {
  const e = com12x36(), turnos = gerarEscala(e);
  const primeiro = turnos.find((t) => t.pessoaId === 'p1' && t.dia === 0);
  primeiro.fim += 30;
  assert.deepEqual(daPessoa(e, turnos, 'p1', 'plantao-12h'),
    [{ nivel: 'erro', regra: 'plantao-12h', semana: 0, dia: 0, pessoaId: 'p1', dados: { relogioMin: 750 } }]);
});

test('dois plantões seguidos: descanso de 36 h', () => {
  const e = com12x36();
  const turnos = [...gerarEscala(e), { pessoaId: 'p1', dia: 1, inicio: 420, fim: 1140, intervalo: { inicio: 750, fim: 810 }, manual: true }];
  const descanso = daPessoa(e, turnos, 'p1', 'descanso-36h');
  assert.deepEqual(descanso, [
    { nivel: 'erro', regra: 'descanso-36h', semana: 0, dia: 1, pessoaId: 'p1', dados: { livreMin: 720 } },
    { nivel: 'erro', regra: 'descanso-36h', semana: 0, dia: 2, pessoaId: 'p1', dados: { livreMin: 720 } }]);
  assert.deepEqual(daPessoa(e, turnos, 'p1', 'descanso-11h'), []);
});

test('intervalo indenizado: sem intervalo e sem erro de intervalo', () => {
  const e = com12x36(undefined, { indenizado: true }), turnos = gerarEscala(e);
  const deP1 = turnos.filter((t) => t.pessoaId === 'p1');
  assert.ok(deP1.length > 0);
  for (const t of deP1) assert.equal(t.intervalo, null);
  for (const regra of ['intervalo-obrigatorio', 'pausa-15', 'seis-horas-seguidas']) {
    assert.deepEqual(daPessoa(e, turnos, 'p1', regra), [], regra);
  }

  const sem = com12x36(), outros = gerarEscala(sem);
  outros.find((t) => t.pessoaId === 'p1' && t.dia === 0).intervalo = null;
  assert.deepEqual(daPessoa(sem, outros, 'p1', 'intervalo-obrigatorio'),
    [{ nivel: 'erro', regra: 'intervalo-obrigatorio', semana: 0, dia: 0, pessoaId: 'p1', dados: { motivo: 'sem-intervalo' } }]);
});

test('plantão noturno de 12 h de relógio não passa do limite; as horas mostram a hora noturna', () => {
  const e = com12x36(lojaTodosOsDias('00:00', '00:00'), { entrada: 1140 });
  const turnos = gerarEscala(e, COM_NOTURNO);
  const achados = conferir(e, turnos, COM_NOTURNO);
  assert.deepEqual(achados.filter((a) => a.regra === 'plantao-12h'), []);
  assert.deepEqual(achados.filter((a) => a.pessoaId === 'p1' && a.nivel === 'erro'), []);
  const linha = montarSemana(e, turnos, 0, COM_NOTURNO).dias[0].linhas.find((l) => l.pessoaId === 'p1');
  assert.match(linha.conta, /hora noturna/);
});

test('troca de 5x2 para 12x36 na semana 3', () => {
  const e = com12x36();
  e.equipe[0].jornadas = [{ desde: null, jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j9', rodizio: 0 }];
  const geradas = gerarEscala(e);
  const livres = [0, 1, 2, 3, 4, 5, 6].filter((d) => !geradas.some((t) => t.pessoaId === 'p1' && t.dia === d));
  assert.ok(livres.length > 0);
  const turnos = [...geradas, ...livres.map((dia) => ({ pessoaId: 'p1', dia, inicio: 480, fim: 720, intervalo: null, manual: true }))];
  const achados = conferir(e, turnos).filter((a) => a.pessoaId === 'p1');

  assert.ok(achados.some((a) => a.regra === 'repouso-semanal' && a.semana === 0));
  const daEscolha5 = ['limite-diario', 'repouso-semanal', 'limite-semanal', 'acima-da-carga', 'carga-nao-preenchida',
    'folga-preferida', 'dias-seguidos', 'domingo-comercio'];
  assert.deepEqual(achados.filter((a) => a.semana >= 2 && daEscolha5.includes(a.regra)), []);
  assert.ok(turnos.some((t) => t.pessoaId === 'p1' && t.dia === 14));
  assert.deepEqual(achados.filter((a) => a.regra === 'descanso-36h' && a.dia === 14), []);
});

test('no 12x36 o trecho seguido é medido pelo relógio', () => {
  const e = com12x36(lojaTodosOsDias('00:00', '00:00'), { entrada: 1140 });
  const noturno = { pessoaId: 'p1', dia: 0, inicio: 1140, fim: 1860, intervalo: { inicio: 1470, fim: 1530 }, manual: true };
  assert.deepEqual(daPessoa(e, [noturno], 'p1', 'seis-horas-seguidas', COM_NOTURNO), []);
  // intervalo das 01:30 às 02:30: o trecho das 19:00 à 01:30 tem 6h30 de relógio
  const longo = { ...noturno, intervalo: { inicio: 1530, fim: 1590 } };
  assert.deepEqual(daPessoa(e, [longo], 'p1', 'seis-horas-seguidas', COM_NOTURNO),
    [{ nivel: 'erro', regra: 'seis-horas-seguidas', semana: 0, dia: 0, pessoaId: 'p1', dados: { trechoSetimos: 390 * 7 } }]);
  // no 5x2 continua a hora convertida: 22:00 às 03:30 são 5h30 de relógio e mais de 6h de trabalho
  const p3 = { pessoaId: 'p3', dia: 0, inicio: 1320, fim: 1770, intervalo: { inicio: 1650, fim: 1710 }, manual: true };
  assert.deepEqual(daPessoa(e, [p3], 'p3', 'seis-horas-seguidas', COM_NOTURNO).map((a) => a.dia), [0]);
});
