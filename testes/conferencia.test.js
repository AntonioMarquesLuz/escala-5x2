import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferir } from '../site/js/motor/conferencia.js';
import { calcularCobertura } from '../site/js/motor/cobertura.js';
import { folgasDaPessoa } from '../site/js/motor/folgas.js';
import { lojaTodosOsDias, pessoa, entradas, turno, COM_NOTURNO, comLeitura, escalaFeitaAMao } from './apoio/fixtures.js';

const erros = (e, t, c = COM_NOTURNO) => conferir(e, t, c).filter((a) => a.nivel === 'erro');
const ALMOCO = ['12:00', '13:00'];
// Escala base: de segunda a sexta, 08:00–17:00, almoço 12:00–13:00, nas quatro semanas.
const B = (pessoaId) => [0, 1, 2, 3].flatMap((s) => [0, 1, 2, 3, 4].map((d) => turno(pessoaId, 7 * s + d, '08:00', '17:00', ALMOCO)));
const loja = (abre = '07:00', fecha = '21:00') => lojaTodosOsDias(abre, fecha);
const E = (extras = {}, opcoes = {}, l = loja()) => entradas(l, [pessoa('p1', extras)], opcoes);
// Tira da escala os turnos dos dias dos turnos novos e põe os novos no lugar.
const trocar = (base, ...novos) => [...base.filter((t) => !novos.some((n) => n.dia === t.dia)), ...novos];
const semana = (s, dias, inicio, fim, almoco = null) => dias.map((d) => turno('p1', 7 * s + d, inicio, fim, almoco));
const daRegra = (lista, regra) => lista.filter((a) => a.regra === regra);
// "Só": a lista de erros tem exatamente este item.
const so = (lista, achado) => assert.deepEqual(lista, [{ nivel: 'erro', pessoaId: 'p1', dados: {}, ...achado }]);

test('a base não tem erro', () => {
  const r = conferir(E(), B('p1'), COM_NOTURNO);
  assert.deepEqual(r.filter((a) => a.nivel === 'erro'), []);
  const avisos = r.filter((a) => a.nivel === 'aviso');
  assert.deepEqual([...new Set(avisos.map((a) => a.regra))].sort(), ['falta-cobertura', 'feriado']);
  assert.deepEqual(daRegra(avisos, 'feriado'), [
    { nivel: 'aviso', regra: 'feriado', semana: 1, dia: 11, pessoaId: null, dados: { data: '2026-12-25' } },
    { nivel: 'aviso', regra: 'feriado', semana: 2, dia: 18, pessoaId: null, dados: { data: '2027-01-01' } }]);
});

test('uma folga só', () => {
  const t = [...semana(0, [0, 1, 2, 3, 4, 5], '08:00', '14:00'), ...B('p1').filter((x) => x.dia >= 7)];
  so(erros(E(), t), { regra: 'repouso-semanal', semana: 0, dia: null, dados: { folgas: 1 } });
});

test('limite semanal', () => {
  const t = [...semana(0, [0, 1, 2, 3, 4, 5], '08:00', '17:00', ALMOCO), ...B('p1').filter((x) => x.dia >= 7)];
  assert.ok(erros(E(), t).some((a) => a.regra === 'limite-semanal' && a.semana === 0));
});

test('8h30 no dia', () => {
  const r = conferir(E(), trocar(B('p1'), turno('p1', 0, '08:00', '17:30', ALMOCO)), COM_NOTURNO);
  so(r.filter((a) => a.nivel === 'erro'), { regra: 'limite-diario', semana: 0, dia: 0, dados: { trabalhoSetimos: 3570, tetoMin: 480 } });
  assert.deepEqual(daRegra(r, 'acima-da-carga'), [{ nivel: 'aviso', regra: 'acima-da-carga', semana: 0, dia: null, pessoaId: 'p1',
    dados: { trabalhoSetimos: 2430 * 7, cargaEfetivaMin: 2400 } }]);
});

test('convenção', () => {
  const t = trocar(B('p1'), turno('p1', 0, '08:00', '17:24', ALMOCO));
  assert.deepEqual(erros(E({}, { convencao: true }), t), []);
  assert.ok(erros(E({ carga: 30 }, { convencao: true }), t).some((a) => a.regra === 'limite-diario' && a.dia === 0));
  assert.ok(erros(E({}, { convencao: true, primeiraSemana: '2027-12-13' }), t).some((a) => a.regra === 'limite-diario' && a.dia === 0));
});

test('dez horas entre turnos', () => {
  const t = trocar(B('p1'), turno('p1', 0, '12:00', '21:00', ['15:00', '16:00']), turno('p1', 1, '07:00', '16:00', ALMOCO));
  so(erros(E(), t), { regra: 'descanso-11h', semana: 0, dia: 1, dados: { livreMin: 600 } });
});

test('sete horas sem intervalo', () => {
  so(erros(E(), trocar(B('p1'), turno('p1', 0, '08:00', '15:00'))),
    { regra: 'intervalo-obrigatorio', semana: 0, dia: 0, dados: { motivo: 'sem-intervalo' } });
});

test('intervalo curto e longo', () => {
  so(erros(E(), trocar(B('p1'), turno('p1', 0, '08:00', '16:30', ['12:00', '12:30']))),
    { regra: 'intervalo-obrigatorio', semana: 0, dia: 0, dados: { motivo: 'curto' } });
  so(erros(E(), trocar(B('p1'), turno('p1', 0, '08:00', '18:30', ['12:00', '14:30']))),
    { regra: 'intervalo-obrigatorio', semana: 0, dia: 0, dados: { motivo: 'longo' } });
});

// Súmula 118 do TST: na jornada de até 6h, o intervalo além da pausa legal é tempo à disposição (hora extra).
test('almoço em turno de até 6 horas de trabalho', () => {
  const curto = { regra: 'intervalo-obrigatorio', semana: 0, dia: 0, dados: { motivo: 'jornada-curta' } };
  so(erros(E(), trocar(B('p1'), turno('p1', 0, '08:00', '14:00', ALMOCO))), curto);
  so(erros(E(), trocar(B('p1'), turno('p1', 0, '08:00', '15:00', ALMOCO))), curto);
  so(erros(E(), trocar(B('p1'), turno('p1', 0, '08:00', '13:00', ['11:00', '12:00']))), curto);
  assert.deepEqual(erros(E(), trocar(B('p1'), turno('p1', 0, '08:00', '15:30', ALMOCO))), []);
});

test('sete horas seguidas', () => {
  so(erros(E(), trocar(B('p1'), turno('p1', 0, '07:00', '16:00', ['14:00', '15:00']))),
    { regra: 'seis-horas-seguidas', semana: 0, dia: 0, dados: { trechoSetimos: 2940 } });
});

test('três domingos seguidos', () => {
  const quaADom = [2, 3, 4, 5, 6], quaASab = [2, 3, 4, 5];
  const t = [0, 1, 2].flatMap((s) => semana(s, quaADom, '08:00', '17:00', ALMOCO)).concat(semana(3, quaASab, '08:00', '17:00', ALMOCO));
  so(erros(E(), t), { regra: 'domingo-comercio', semana: 2, dia: 20 });
  assert.deepEqual(erros(E({}, { domingoComercio: false }), t), []);
  const t2 = [0, 1].flatMap((s) => semana(s, quaADom, '08:00', '17:00', ALMOCO))
    .concat([2, 3].flatMap((s) => semana(s, quaASab, '08:00', '17:00', ALMOCO)));
  assert.deepEqual(erros(E(), t2), []);
});

test('hora noturna entra no teto', () => {
  const l = loja('14:00', '23:00');
  so(erros(E({}, {}, l), [turno('p1', 0, '14:00', '23:00', ['18:00', '19:00'])]),
    { regra: 'limite-diario', semana: 0, dia: 0, dados: { trabalhoSetimos: 3420, tetoMin: 480 } });
  assert.deepEqual(erros(E({}, {}, l), [turno('p1', 0, '14:30', '23:00', ['18:00', '19:00'])]), []);
});

test('quem não trabalha à noite', () => {
  const e = E({ naoTrabalhaNoite: true });
  so(erros(e, [turno('p1', 0, '14:00', '22:30', ['18:00', '19:00'])]), { regra: 'noite-proibida', semana: 0, dia: 0 });
  assert.deepEqual(erros(e, [turno('p1', 0, '13:00', '22:00', ['18:00', '19:00'])]), []);
});

test('descanso em volta da folga', () => {
  const e = E({}, {}, loja('06:00', '20:00'));
  const cedo = (s, dias) => semana(s, dias, '06:00', '15:00', ['11:00', '12:00']);
  const resto = [1, 2, 3].flatMap((s) => cedo(s, [0, 1, 2, 3, 4]));
  const t = [turno('p1', 0, '11:00', '20:00', ['14:00', '15:00']), ...cedo(0, [2, 3, 4, 5]), ...resto];
  const r = conferir(e, t, COM_NOTURNO);
  so(r.filter((a) => a.nivel === 'erro'), { regra: 'repouso-semanal', semana: 0, dia: null, dados: { folgas: 1 } });
  assert.deepEqual(daRegra(r, 'sem-turno-sem-descanso'), [{ nivel: 'info', regra: 'sem-turno-sem-descanso', semana: 0, dia: 1,
    pessoaId: 'p1', dados: { horasLivresMin: 2040, faltouMin: 60 } }]);
  assert.deepEqual(erros(e, t, comLeitura('descansoFolgaHoras', 0)), []);
  assert.deepEqual(erros(e, trocar(t, turno('p1', 2, '07:00', '16:00', ALMOCO))), []);
});

test('sete dias seguidos', () => {
  const seis = (s, dias) => semana(s, dias, '08:00', '14:00');
  const t = [...seis(0, [2, 3, 4, 5, 6]), ...seis(1, [0, 1, 4, 5]), ...seis(2, [0, 1, 2, 3, 4]), ...seis(3, [0, 1, 2, 3, 4])];
  so(erros(E(), t), { regra: 'dias-seguidos', semana: 1, dia: 8, dados: { seguidos: 7 } });
  assert.deepEqual(erros(E(), t, comLeitura('maxDiasSeguidos', 0)), []);
});

test('dia em que não pode', () => {
  assert.deepEqual(daRegra(erros(E({ naoPode: [2] }), B('p1')), 'dia-indisponivel').map((a) => a.dia), [2, 9, 16, 23]);
});

test('fim de turno em dia que não pode', () => {
  so(erros(E({ naoPode: [2] }, {}, loja('18:00', '02:00')), [turno('p1', 1, '18:00', '02:00', ['21:00', '22:00'])]),
    { regra: 'dia-indisponivel', semana: 0, dia: 2 });
});

test('intervalo pela hora convertida', () => {
  const e = E({}, {}, loja('00:00', '00:00')), t = [turno('p1', 0, '22:00', '03:30')];
  so(erros(e, t), { regra: 'intervalo-obrigatorio', semana: 0, dia: 0, dados: { motivo: 'sem-intervalo' } });
  assert.deepEqual(erros(e, t, comLeitura('intervaloPelaHoraConvertida', false)), []);
});

test('avisos e informações', () => {
  const nasSemanas = (lista) => lista.map((a) => a.semana);
  assert.deepEqual(nasSemanas(daRegra(conferir(E({ carga: 20 }), B('p1'), COM_NOTURNO), 'acima-da-carga')), [0, 1, 2, 3]);
  assert.deepEqual(daRegra(conferir(E({ folgaPreferida: 0 }), B('p1'), COM_NOTURNO), 'folga-preferida').map((a) => [a.nivel, a.dia]),
    [['info', 0], ['info', 7], ['info', 14], ['info', 21]]);
  const semSextas = daRegra(conferir(E(), B('p1').filter((t) => t.dia % 7 !== 4), COM_NOTURNO), 'carga-nao-preenchida');
  assert.deepEqual(semSextas, [0, 1, 2, 3].map((s) => ({ nivel: 'info', regra: 'carga-nao-preenchida', semana: s, dia: null,
    pessoaId: 'p1', dados: { trabalhoSetimos: 13440, cargaMin: 2400 } })));
  assert.deepEqual(daRegra(conferir(E(), [turno('p1', 0, '08:00', '13:00')], COM_NOTURNO), 'pausa-15'),
    [{ nivel: 'info', regra: 'pausa-15', semana: 0, dia: 0, pessoaId: 'p1', dados: {} }]);
});

for (const [abre, fecha] of [['07:00', '21:00'], ['06:00', '20:00']]) {
  test(`escala feita à mão (${abre}–${fecha})`, () => {
    const { entradas: e, turnos } = escalaFeitaAMao(abre, fecha);
    assert.deepEqual(erros(e, turnos), []);
    assert.equal(calcularCobertura(e.loja, turnos).faltaTotalMin, 180);
    const p3 = folgasDaPessoa(turnos.filter((t) => t.pessoaId === 'p3'), e.equipe[2]);
    assert.deepEqual(p3.rotulos.slice(0, 7), ['trabalho', 'folga', 'trabalho', 'trabalho', 'folga', 'sem-turno', 'trabalho']);
  });
}

test('escala feita à mão: os turnos da descrição', () => {
  const { turnos } = escalaFeitaAMao('07:00', '21:00');
  assert.deepEqual(turnos.slice(0, 2), [turno('p2', 0, '12:00', '21:00', ['15:00', '16:00']), turno('p3', 0, '07:00', '16:00', ALMOCO)]);
  assert.deepEqual(turnos.filter((t) => t.dia === 8), [turno('p2', 8, '08:00', '17:00', ['13:00', '14:00']), turno('p3', 8, '12:00', '21:00', ['15:00', '16:00'])]);
  assert.deepEqual(turnos.find((t) => t.dia === 1 && t.pessoaId === 'p1'), turno('p1', 1, '07:00', '16:00', ALMOCO));
});

// Decisões que nenhuma linha da tabela exercita.

test('quem está fora da escala não entra na conferência, nem na cobertura', () => {
  const sozinho = conferir(E(), B('p1'), COM_NOTURNO);
  const e = entradas(loja(), [pessoa('p1'), pessoa('p2', { foraDaEscala: true })]);
  const t = [...B('p1'), turno('p2', 0, '17:00', '21:00'), turno('p2', 1, '00:00', '23:00'), turno('p9', 5, '07:00', '21:00')];
  assert.deepEqual(conferir(e, t, COM_NOTURNO), sozinho);
});

test('ordem: nível, semana, dia, pessoa e regra', () => {
  const REGRAS = ['repouso-semanal', 'limite-semanal', 'limite-diario', 'descanso-11h', 'intervalo-obrigatorio',
    'seis-horas-seguidas', 'domingo-comercio', 'noite-proibida', 'dias-seguidos', 'dia-indisponivel', 'falta-cobertura',
    'acima-da-carga', 'feriado', 'folga-preferida', 'carga-nao-preenchida', 'sem-turno-sem-descanso', 'pausa-15'];
  const EQUIPE = ['p1', 'p2'];
  const chave = (a) => [['erro', 'aviso', 'info'].indexOf(a.nivel), a.semana, a.dia ?? -1, EQUIPE.indexOf(a.pessoaId), REGRAS.indexOf(a.regra)];
  const e = entradas(loja(), EQUIPE.map((id) => pessoa(id)));
  const t = [turno('p2', 0, '08:00', '17:00'), ...trocar(B('p1'), turno('p1', 0, '08:00', '17:30', ['12:00', '12:30']))];
  const r = conferir(e, t, COM_NOTURNO);
  assert.deepEqual(r.slice(0, 4).map((a) => [a.pessoaId, a.regra]), [['p1', 'limite-diario'], ['p1', 'intervalo-obrigatorio'],
    ['p2', 'limite-diario'], ['p2', 'intervalo-obrigatorio']]);
  assert.deepEqual(r.find((a) => a.nivel === 'aviso'), { nivel: 'aviso', regra: 'acima-da-carga', semana: 0, dia: null, pessoaId: 'p1',
    dados: { trabalhoSetimos: 2460 * 7, cargaEfetivaMin: 2400 } });
  for (let i = 1; i < r.length; i++) {
    const [a, b] = [chave(r[i - 1]), chave(r[i])];
    const k = a.findIndex((v, j) => v !== b[j]);
    assert.ok(k === -1 || a[k] < b[k], `${i}: ${JSON.stringify(r[i - 1])} antes de ${JSON.stringify(r[i])}`);
  }
});

test('turnos sobrepostos: descanso de 0 minuto, sem número estranho', () => {
  const t = [turno('p1', 0, '08:00', '17:00', ALMOCO), turno('p1', 0, '10:00', '14:00')];
  assert.deepEqual(daRegra(erros(E(), t), 'descanso-11h'),
    [{ nivel: 'erro', regra: 'descanso-11h', semana: 0, dia: 0, pessoaId: 'p1', dados: { livreMin: 0 } }]);
});

test('5h30 com 30 minutos de intervalo: erro de jornada curta, sem pausa de 15', () => {
  const r = conferir(E(), [turno('p1', 0, '08:00', '14:00', ['11:00', '11:30'])], COM_NOTURNO);
  so(r.filter((a) => a.nivel === 'erro' || a.regra === 'pausa-15'),
    { regra: 'intervalo-obrigatorio', semana: 0, dia: 0, dados: { motivo: 'jornada-curta' } });
});

test('oito dias seguidos: um erro, no sétimo dia', () => {
  const t = [0, 1, 2, 3, 4, 5, 6, 7].map((d) => turno('p1', d, '08:00', '14:00'));
  assert.deepEqual(daRegra(erros(E(), t), 'dias-seguidos'),
    [{ nivel: 'erro', regra: 'dias-seguidos', semana: 0, dia: 6, pessoaId: 'p1', dados: { seguidos: 8 } }]);
});

test('dia em que não pode: um erro por dia, no dia da segunda que o turno invade', () => {
  const t = [turno('p1', 1, '18:00', '02:00', ['21:00', '22:00']), turno('p1', 2, '08:00', '12:00')];
  assert.deepEqual(daRegra(erros(E({ naoPode: [2] }), t), 'dia-indisponivel').map((a) => a.dia), [2]);
});

test('dia em que não pode: turno que vira a noite no último domingo do período', () => {
  const noturno = (dia, fim = '06:00') => [turno('p1', dia, '22:00', fim, ['02:00', '03:00'])];
  const indisp = (dia, fim) => daRegra(erros(E({ naoPode: [0] }), noturno(dia, fim)), 'dia-indisponivel');
  // Dentro do período: o achado cai na segunda, como sempre.
  assert.deepEqual(indisp(6), [{ nivel: 'erro', regra: 'dia-indisponivel', semana: 1, dia: 7, pessoaId: 'p1', dados: {} }]);
  // A segunda do dia 28 está fora das quatro semanas: o achado fica no domingo do turno e diz isso.
  assert.deepEqual(indisp(27), [{ nivel: 'erro', regra: 'dia-indisponivel', semana: 3, dia: 27, pessoaId: 'p1', dados: { passaPara: 0 } }]);
  // Terminando à meia-noite, o turno não chega à segunda.
  assert.deepEqual(daRegra(erros(E({ naoPode: [0] }), [turno('p1', 27, '16:00', '24:00', ['19:00', '20:00'])]), 'dia-indisponivel'), []);
  // Domingo também proibido: um erro só, e do próprio domingo.
  assert.deepEqual(daRegra(erros(E({ naoPode: [0, 6] }), noturno(27)), 'dia-indisponivel').map((a) => [a.dia, a.dados]), [[27, {}]]);
});

test('feriado em dia de loja fechada também aparece', () => {
  const l = loja(); l.dias[4].aberto = false;
  assert.deepEqual(daRegra(conferir(E({}, {}, l), [], COM_NOTURNO), 'feriado').map((a) => a.dia), [11, 18]);
});
