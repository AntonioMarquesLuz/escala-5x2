import { dadosComEscala, jornada12x36, jornadaDeCiclo, lojaDoAtalho, lojaTodosOsDias } from './apoio/fixtures.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../site/js/config.js';
import { diasEntre, ehSegunda } from '../site/js/motor/calendario.js';
import { jornadaNaSemana, periodoEm, segundaDaSemana } from '../site/js/motor/jornadas.js';
import { validarDados } from '../site/js/dados/formato.js';
import {
  alternarFolga, avisosDaJornada, avisosDoCiclo, cicloCompleto, comCiclo, comDomingo, duplicarJornada, erroDoAlmocoFixo, excluirJornada, horarioPadrao, horasDoCiclo, jornadaPadrao,
  lerHoras, letraDoRodizio, mudarSemanasDoCiclo, mudarTipo, novaJornada, pessoasNaJornada, pessoasNoRodizio, podeExcluirJornada, podeIncluirJornada,
  regrasDaJornada, removerTroca, rodizioSugerido, rodizios, rotulosDosRodizios, semCiclo, trocarJornada, usaFolgaPreferida, usaInicioDoCiclo, validarJornada,
} from '../site/js/dados/jornadas.js';

const per = (desde, jornadaId) => ({ desde, jornadaId, rodizio: 0 });
const j1 = jornadaPadrao();
const mk = (id, h) => ({ id, nome: id, tipo: '5x2', semanalH: h, ciclo: null, horario: null, horarioPorDia: false });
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
  assert.deepEqual(novaJornada([j1]), { id: 'j2', nome: 'Jornada 2', tipo: '5x2', semanalH: 40, ciclo: null, horario: null, horarioPorDia: false });
  assert.equal(novaJornada([j1, mk('j7', 30)]).id, 'j8');
  assert.deepEqual(duplicarJornada([j1], 'j1'), { id: 'j2', nome: 'Jornada padrão (cópia)', tipo: '5x2', semanalH: 40, ciclo: null, horario: null, horarioPorDia: false });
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

test('duplicar leva o ciclo e o horário por cópia profunda', () => {
  const origem = { ...j1, ciclo: [[5, 6]], horario: horarioPadrao(), horarioPorDia: true };
  const copia = duplicarJornada([origem], 'j1');
  assert.deepEqual([copia.ciclo, copia.horario, copia.horarioPorDia], [origem.ciclo, origem.horario, true]);
  copia.ciclo[0][0] = 0; copia.horario[0].fim = 1;
  assert.deepEqual(origem.ciclo, [[5, 6]]); assert.equal(origem.horario[0].fim, 1020);
  assert.deepEqual(horarioPadrao(), Array(7).fill({ inicio: 480, fim: 1020 }));
  assert.equal(usaInicioDoCiclo([j1]), false); assert.equal(usaInicioDoCiclo([j1, origem]), true);
});

test('ciclo: a 3ª folga é recusada, a semana pode ficar incompleta', () => {
  const c = [[5, 6]];
  assert.equal(alternarFolga(c, 0, 2), null);
  assert.deepEqual(alternarFolga(c, 0, 6), [[5]]);
  assert.deepEqual(c, [[5, 6]]);
  assert.deepEqual(alternarFolga([[5]], 0, 2), [[2, 5]]);
  assert.equal(cicloCompleto([[2, 5]]), true);
  assert.equal(cicloCompleto([[5]]), false);
});

test('semanas do ciclo: corta ou completa com sábado e domingo, de 1 a 8', () => {
  assert.deepEqual(mudarSemanasDoCiclo([[2, 5]], 3), [[2, 5], [5, 6], [5, 6]]);
  assert.deepEqual(mudarSemanasDoCiclo([[2, 5], [5, 6], [0, 1]], 1), [[2, 5]]);
  assert.equal(mudarSemanasDoCiclo([[2, 5]], 9).length, 8);
  assert.equal(mudarSemanasDoCiclo([[2, 5], [5, 6]], 0).length, 1);
});

test('folga fixa aos domingos', () => {
  assert.deepEqual(comDomingo([[2, 5], [3, 6], [4]], true), [[2, 6], [3, 6], [4, 6]]);
  assert.deepEqual(comDomingo([[2, 6], [3, 6]], false), [[2], [3]]);
});

test('comCiclo grava ciclo, horário padrão e o início do ciclo uma vez só', () => {
  const d = dadosComEscala();
  d.loja.inicioDoCiclo = null;
  comCiclo(d, 'j1', new Date(2026, 11, 9));
  assert.deepEqual(d.jornadas[0].ciclo, [[5, 6]]);
  assert.deepEqual(d.jornadas[0].horario, horarioPadrao());
  assert.equal(d.jornadas[0].horarioPorDia, false);
  assert.equal(d.loja.inicioDoCiclo, '2026-12-14');
  const e = dadosComEscala(); e.opcoes.primeiraSemana = ''; comCiclo(e, 'j1', new Date(2026, 11, 9));
  assert.equal(e.loja.inicioDoCiclo, '2026-12-14');   // a segunda que o passo Escala sugere (de terça em diante, a próxima)
  const g = dadosComEscala(); g.opcoes.primeiraSemana = ''; comCiclo(g, 'j1', new Date(2026, 11, 7));
  assert.equal(g.loja.inicioDoCiclo, '2026-12-07');   // numa segunda, a própria
  const f = dadosComEscala(); f.loja.inicioDoCiclo = '2026-12-21'; comCiclo(f, 'j1', new Date(2026, 11, 9));
  assert.equal(f.loja.inicioDoCiclo, '2026-12-21');
  semCiclo(f, 'j1');
  assert.deepEqual([f.jornadas[0].ciclo, f.jornadas[0].horario, f.jornadas[0].horarioPorDia, f.loja.inicioDoCiclo], [null, null, false, '2026-12-21']);
});

test('validarJornada: ciclo incompleto e ciclo sem horário', () => {
  assert.deepEqual(validarJornada({ ...j1, ciclo: [[5]], horario: horarioPadrao() }), ['ciclo-incompleto']);
  assert.deepEqual(validarJornada({ ...j1, ciclo: [[5, 6]], horario: null }), ['ciclo-sem-horario']);
  assert.deepEqual(validarJornada({ ...j1, ciclo: [[5, 6]], horario: horarioPadrao() }), []);
});

test('rodízio sugerido: o com menos gente na escala', () => {
  const j = { ...j1, id: 'j9', ciclo: [[5, 6], [2, 6], [0, 6]] };
  const em = (id, rodizio, extra = {}) => ({ id, foraDaEscala: false, jornadas: [{ desde: null, jornadaId: 'j9', rodizio }], ...extra });
  const equipe = [em('p1', 0), em('p2', 0), em('p3', 5), em('p4', 1, { foraDaEscala: true })];
  assert.deepEqual(pessoasNoRodizio(equipe, 'j9', 3), [2, 0, 1]);
  assert.equal(rodizioSugerido(equipe, j), 1);
  assert.equal(rodizioSugerido(equipe, j, 'p1'), 1);
  assert.equal(rodizios(j), 3); assert.equal(rodizios(j1), 1);
  assert.equal(letraDoRodizio(0), 'A'); assert.equal(letraDoRodizio(2), 'C');
});

test('troca de jornada leva o rodízio; folga preferida só com algum período sem ciclo', () => {
  const j9 = { ...j1, id: 'j9', ciclo: [[5, 6], [2, 6], [0, 6]] };
  const q = { jornadas: [per(null, 'j1')] };
  trocarJornada(q, '2026-12-28', 'j9', 2);
  assert.deepEqual(q.jornadas[1], { desde: '2026-12-28', jornadaId: 'j9', rodizio: 2 });
  trocarJornada(q, '2026-12-28', 'j9', 1);
  assert.equal(q.jornadas[1].rodizio, 1);
  assert.equal(usaFolgaPreferida(q, [j1, j9]), true);
  assert.equal(usaFolgaPreferida({ jornadas: [per(null, 'j9')] }, [j1, j9]), false);
});

test('horas e avisos do ciclo', () => {
  const j = { ...jornadaPadrao(), ciclo: [[0, 1]], horario: horarioPadrao() };
  const loja = lojaDoAtalho('loja');
  assert.deepEqual(horasDoCiclo(j, loja), [32 * 60 * 7]);
  assert.deepEqual(avisosDoCiclo(j, loja), [
    'o ciclo manda trabalhar em dia em que a loja fecha (Domingo); nesse dia a pessoa fica sem turno',
    'horário fixo fora do horário da loja (Sábado); o turno entra como está']);
  assert.deepEqual(avisosDoCiclo(j, lojaTodosOsDias('08:00', '18:00')), []);
  assert.deepEqual(horasDoCiclo(jornadaPadrao(), loja), []);
  assert.deepEqual(avisosDoCiclo(jornadaPadrao(), loja), []);
});

test('rótulos dos rodízios: folgas da semana, quantos e o sugerido', () => {
  const d = dadosComEscala();
  d.jornadas.push({ ...jornadaPadrao(), id: 'j2', nome: 'Ciclo', ciclo: [[5, 6], [2, 6], [0, 6]], horario: horarioPadrao() });
  d.loja.inicioDoCiclo = '2026-12-14';
  d.equipe[1].jornadas[0].jornadaId = 'j2';
  assert.deepEqual(rotulosDosRodizios(d, 'j2', 'p1', '2026-12-14'), [
    'A · 1 pessoa · folgas na semana de 14/12: Sáb e Dom',
    'B · ninguém · folgas na semana de 14/12: Qua e Dom (sugerido)',
    'C · ninguém · folgas na semana de 14/12: Seg e Dom']);
  assert.ok(rotulosDosRodizios(d, 'j2', 'p1', '2026-12-21')[0].endsWith('folgas na semana de 21/12: Qua e Dom'));
});

test('mudarTipo: 12x36 e de volta', () => {
  const d = dadosComEscala(); d.loja.inicioDoCiclo = null;
  mudarTipo(d, 'j1', '12x36', new Date(2026, 11, 9));
  assert.deepEqual(d.jornadas[0], { id: 'j1', nome: 'Jornada padrão', tipo: '12x36', entrada: 420, indenizado: false });
  assert.equal(d.loja.inicioDoCiclo, '2026-12-14');
  assert.equal(validarDados(d).ok, true);
  assert.equal(rodizios(d.jornadas[0]), 2);
  assert.equal(usaInicioDoCiclo(d.jornadas), true);
  assert.equal(usaFolgaPreferida(d.equipe[0], d.jornadas), false);
  assert.deepEqual(validarJornada({ ...d.jornadas[0], nome: ' ' }), ['nome-vazio']);
  assert.deepEqual(avisosDaJornada(d.jornadas[0], { ...d.opcoes, convencao: true }), []);
  const antes = structuredClone(d);
  mudarTipo(d, 'j1', '12x36', new Date(2026, 11, 9));
  assert.deepEqual(d, antes);   // mesmo tipo: nada muda
  mudarTipo(d, 'j1', '5x2', new Date(2026, 11, 9));
  assert.deepEqual(d.jornadas[0], { id: 'j1', nome: 'Jornada padrão', tipo: '5x2', semanalH: 40, ciclo: null, horario: null, horarioPorDia: false });
  assert.equal(validarDados(d).ok, true);
});

test('12x36: regras, avisos da loja e rótulos dos rodízios', () => {
  assert.deepEqual(regrasDaJornada(jornada12x36('j9')), [
    'Plantão de 12h de relógio, dia sim, dia não, nos rodízios A e B',
    '36h de descanso entre um plantão e o seguinte',
    'Intervalo de 1h dentro do plantão, salvo se o intervalo for indenizado',
    'Hora noturna conta nas horas mostradas, não no limite de 12h',
    'Não valem para o 12x36: o limite por dia e por semana, as 2 folgas por semana, o domingo do comércio e o limite de dias seguidos',
  ]);
  assert.deepEqual(avisosDoCiclo(jornada12x36('j9'), lojaDoAtalho('loja')), [
    'o ciclo manda trabalhar em dia em que a loja fecha (Domingo); nesse dia não há plantão',
    'plantão fora do horário da loja (Segunda, Terça, Quarta, Quinta, Sexta e Sábado); o plantão entra como está']);
  assert.deepEqual(avisosDoCiclo(jornada12x36('j9'), lojaTodosOsDias('07:00', '19:00')), []);
  const noite = jornada12x36('j9', { entrada: 1140 });
  assert.deepEqual(avisosDoCiclo(noite, lojaTodosOsDias('00:00', '00:00')), []);
  assert.match(avisosDoCiclo(noite, lojaTodosOsDias('08:00', '18:00'))[0], /Segunda, Terça, Quarta, Quinta, Sexta, Sábado e Domingo/);
  assert.match(avisosDoCiclo(noite, lojaTodosOsDias('08:00', '02:00'))[0], /plantão fora do horário da loja/);
  const semDomingo = lojaTodosOsDias('00:00', '00:00');
  semDomingo.dias[6] = { ...semDomingo.dias[6], aberto: false };
  assert.match(avisosDoCiclo(noite, semDomingo).at(-1), /plantão fora do horário da loja \(Sábado\)/);
  const fixa = (inicio, fim) => jornadaDeCiclo('j8', [[5, 6]], { inicio, fim });
  assert.deepEqual(avisosDoCiclo(fixa(1320, 1800), lojaTodosOsDias('00:00', '00:00')), []);
  assert.match(avisosDoCiclo(fixa(480, 1140), lojaTodosOsDias('08:00', '18:00'))[0], /^horário fixo fora do horário da loja/);
  const d = dadosComEscala();
  d.jornadas.push(jornada12x36('j9'));
  d.loja.inicioDoCiclo = '2026-12-14';
  d.equipe[1].jornadas[0].jornadaId = 'j9';
  assert.deepEqual(rotulosDosRodizios(d, 'j9', 'p1', '2026-12-14'), [
    'A · 1 pessoa · plantões na semana de 14/12: Seg, Qua, Sex e Dom',
    'B · ninguém · plantões na semana de 14/12: Ter, Qui e Sáb (sugerido)']);
  assert.ok(rotulosDosRodizios(d, 'j9', 'p1', '2026-12-21')[0].endsWith('plantões na semana de 21/12: Ter, Qui e Sáb'));
});

test('erroDoAlmocoFixo: dentro do turno, de 1h a 2h', () => {
  const e = (a, b) => erroDoAlmocoFixo({ inicio: 480, fim: 1020, almoco: { inicio: a, fim: b } });
  assert.equal(e(720, 780), null);
  assert.equal(e(720, 750), 'almoco-curto');
  assert.equal(e(660, 810), 'almoco-longo');
  assert.equal(e(420, 480), 'almoco-fora');
  assert.equal(erroDoAlmocoFixo({ inicio: 480, fim: 1020, almoco: null }), null);
  assert.equal(erroDoAlmocoFixo({ inicio: 480, fim: 1020 }), null);
});

test('validarJornada: almoço fixo fora do turno, curto ou longo', () => {
  const com = (almoco) => { const horario = horarioPadrao(); horario[2].almoco = almoco; return validarJornada({ ...j1, ciclo: [[5, 6]], horario }); };
  assert.deepEqual(com({ inicio: 720, fim: 780 }), []);
  assert.deepEqual(com({ inicio: 420, fim: 480 }), ['almoco-fora']);
  assert.deepEqual(com({ inicio: 720, fim: 750 }), ['almoco-curto']);
  assert.deepEqual(com({ inicio: 600, fim: 780 }), ['almoco-longo']);
});
