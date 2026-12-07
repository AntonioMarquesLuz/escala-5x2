import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../site/js/config.js';
import { COM_NOTURNO, dadosComEscala, jornadasDe, lojaTodosOsDias, pessoa, turno } from './apoio/fixtures.js';
import { almocoPadrao, gradeDoAjuste, mudarTurno, rascunhoDoDia, turnoSugerido, virarFolga, virarTrabalho } from '../site/js/dados/ajuste.js';
import { almocosIguais, assinaturaDasEntradas, escalaDesatualizada, validarDados } from '../site/js/dados/formato.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { medirTurno } from '../site/js/motor/tempo.js';

const base = () => { const d = dadosComEscala(); d.escala.turnos = [0, 1, 2, 3, 4].map((dia) => turno('p1', dia, '08:00', '17:00', ['12:00', '13:00'])); return d; };
test('virar trabalho põe o turno mais comum da semana, e a conferência pega o erro', () => {
  const d = virarTrabalho(base(), 'p1', 5);
  const novo = d.escala.turnos.find((t) => t.dia === 5);
  assert.deepEqual([novo.inicio, novo.fim, novo.intervalo, novo.manual], [480, 1020, { inicio: 720, fim: 780 }, true]);
  assert.ok(conferir(d, d.escala.turnos).some((a) => a.nivel === 'erro' && a.regra === 'limite-semanal'));
  assert.equal(escalaDesatualizada(d), false);
});
test('virar folga tira o turno', () => assert.equal(virarFolga(base(), 'p1', 0).escala.turnos.some((t) => t.dia === 0), false));
test('mudar o horário arredonda para a grade', () => {
  const r = mudarTurno(base(), 'p1', 0, { inicio: 487, fim: 1020, intervalo: { inicio: 720, fim: 780 } });
  assert.equal(r.arredondado, true); assert.equal(r.dados.escala.turnos.find((t) => t.dia === 0).inicio, 480);
});
test('recusas', () => {
  const pedir = (novo, config) => mudarTurno(base(), 'p1', 0, novo, config);
  assert.deepEqual(pedir({ inicio: 600, fim: 600, intervalo: null }), { ok: false, erro: 'fim-antes-do-inicio' });
  assert.deepEqual(pedir({ inicio: 480, fim: 1020, intervalo: { inicio: 420, fim: 480 } }), { ok: false, erro: 'intervalo-fora-do-turno' });
  assert.deepEqual(pedir({ inicio: 840, fim: 1380, intervalo: null }), { ok: false, erro: 'noturno-em-breve' });
  assert.equal(pedir({ inicio: 840, fim: 1380, intervalo: { inicio: 1080, fim: 1140 } }, COM_NOTURNO).ok, true);
});
test('loja que fecha para o almoço: o intervalo de quem atravessa é o fechamento', () => {
  const d = base(); d.loja.almocos = almocosIguais({ inicio: 720, fim: 780 }, 60); d.escala.entradas = assinaturaDasEntradas(d);
  const r = mudarTurno(d, 'p1', 0, { inicio: 480, fim: 1020, intervalo: { inicio: 660, fim: 720 } });
  assert.deepEqual(r.dados.escala.turnos.find((t) => t.dia === 0).intervalo, { inicio: 720, fim: 780 });
});

test('nada do que entra é mudado', () => {
  const d = base(), copia = structuredClone(d);
  turnoSugerido(d, 'p1', 5); virarFolga(d, 'p1', 0); virarTrabalho(d, 'p1', 5);
  mudarTurno(d, 'p1', 0, { inicio: 540, fim: 1080, intervalo: null });
  assert.deepEqual(d, copia);
});
test('todo ajuste deixa a marca e continua aceito pelo formato', () => {
  const rs = [virarFolga(base(), 'p1', 0), virarTrabalho(base(), 'p1', 5),
    mudarTurno(base(), 'p1', 0, { inicio: 540, fim: 1080, intervalo: { inicio: 780, fim: 840 } }).dados];
  for (const r of rs) {
    assert.equal(r.escala.ajustada, true);
    assert.deepEqual(validarDados(r), { ok: true, dados: r });
  }
});
test('o que não muda nada volta igual e sem marca', () => {
  assert.deepEqual(virarFolga(base(), 'p1', 5), base());
  assert.deepEqual(virarTrabalho(base(), 'p1', 0), base());
});
test('turno sugerido: o mais comum da semana; no empate, o do primeiro dia; só a semana do dia conta', () => {
  const a = turno('p1', 0, '08:00', '17:00', ['12:00', '13:00']);
  const b = (dia) => turno('p1', dia, '09:00', '18:00', ['13:00', '14:00']);
  const com = (turnos) => { const d = base(); d.escala.turnos = turnos; return d; };
  assert.deepEqual(turnoSugerido(com([a, b(1), b(2)]), 'p1', 5),
    { pessoaId: 'p1', dia: 5, inicio: 540, fim: 1080, intervalo: { inicio: 780, fim: 840 }, manual: true });
  const empate = turnoSugerido(com([a, b(1)]), 'p1', 5);
  assert.equal(empate.inicio, 480); assert.equal(empate.fim, 1020);
  const outraSemana = com([a, b(7), b(8)]);
  assert.equal(turnoSugerido(outraSemana, 'p1', 5).inicio, 480);
  assert.equal(turnoSugerido(outraSemana, 'p1', 12).inicio, 540);
});
test('turno sugerido de quem não tem turno na semana: da abertura, sem passar do fechamento', () => {
  const sem = () => { const d = dadosComEscala(); d.escala.turnos = d.escala.turnos.filter((t) => t.pessoaId !== 'p1'); return d; };
  assert.deepEqual(turnoSugerido(sem(), 'p1', 0), { pessoaId: 'p1', dia: 0, inicio: 480, fim: 1020, intervalo: { inicio: 720, fim: 780 }, manual: true });
  assert.deepEqual(turnoSugerido(sem(), 'p1', 5), { pessoaId: 'p1', dia: 5, inicio: 480, fim: 720, intervalo: null, manual: true });
  const conv = sem(); conv.opcoes.convencao = true;
  assert.deepEqual(turnoSugerido(conv, 'p1', 0), { pessoaId: 'p1', dia: 0, inicio: 480, fim: 1020, intervalo: { inicio: 720, fim: 780 }, manual: true });
  const fecha = sem(); fecha.loja.almocos = almocosIguais({ inicio: 690, fim: 780 }, 60);
  assert.deepEqual(turnoSugerido(fecha, 'p1', 0).intervalo, { inicio: 690, fim: 780 });
});
// Súmula 118 do TST: até 6h de trabalho, o turno sugerido é corrido e fica de um lado do fechamento.
test('turno sugerido: com até 6 horas de trabalho, sem intervalo e de um lado do fechamento', () => {
  const sem = (abre, fecha, fechaAlmoco = null, carga = 40) => {
    const d = dadosComEscala(); d.escala.turnos = d.escala.turnos.filter((t) => t.pessoaId !== 'p1');
    Object.assign(d.loja.dias[0], { abre, fecha }); d.loja.almocos = almocosIguais(fechaAlmoco, 60);
    d.equipe[0] = pessoa('p1', { carga }); d.jornadas = jornadasDe(d.equipe);
    return d;
  };
  const doTurno = (d, dia = 0) => { const t = turnoSugerido(d, 'p1', dia); return [t.inicio, t.fim, t.intervalo]; };
  const F = { inicio: 720, fim: 780 };
  // O teto do dia não depende da carga: quem tem 30h ainda recebe 8h com almoço, que não quebra a regra.
  assert.deepEqual(doTurno(sem(480, 1080, null, 30)), [480, 1020, { inicio: 720, fim: 780 }]);
  assert.deepEqual(doTurno(sem(480, 1080, F, 30)), [480, 1020, F]);
  assert.deepEqual(doTurno(sem(480, 1080, null, 40)), [480, 1020, { inicio: 720, fim: 780 }]);
  // Cortado no fechamento da loja: 7h de relógio com almoço seriam 6h de trabalho.
  assert.deepEqual(doTurno(sem(480, 900)), [480, 840, null]);
  // Atravessando o fechamento com até 6h de trabalho: o lado que guarda mais do turno; no empate, a manhã.
  assert.deepEqual(doTurno(sem(480, 900, F)), [480, 720, null]);
  assert.deepEqual(doTurno(sem(660, 1080, F)), [780, 1080, null]);
  assert.deepEqual(doTurno(sem(540, 960, F)), [540, 720, null]);
  // Com turno na semana: o mais comum dela, sem ganhar o fechamento como intervalo se fica com até 6h.
  const hist = sem(480, 1080, F); hist.escala.turnos.push(turno('p1', 1, '08:00', '14:00'), turno('p1', 2, '08:00', '14:00'));
  assert.deepEqual(doTurno(hist, 3), [780, 1080, null]);
  const longo = sem(480, 1080, F); longo.escala.turnos.push(turno('p1', 1, '08:00', '15:30'));
  assert.deepEqual(doTurno(longo, 3), [480, 930, F]);
  assert.deepEqual(rascunhoDoDia(sem(480, 900), 'p1', 0), { trabalha: false, inicio: 480, fim: 840, comAlmoco: false, almoco: { inicio: 630, fim: 690 } });
});
test('turno sugerido com hora noturna: as 6 horas são medidas como na conferência', () => {
  const d = dadosComEscala(); d.escala.turnos = [];
  d.loja = lojaTodosOsDias('22:00', '05:00');
  const t = turnoSugerido(d, 'p1', 0, COM_NOTURNO);
  // 6h de relógio à noite passam de 6h de trabalho pela hora convertida: o almoço fica.
  assert.deepEqual([t.inicio, t.fim, t.intervalo], [1320, 1740, { inicio: 1500, fim: 1560 }]);
  assert.deepEqual(conferir({ ...d, equipe: [d.equipe[0]] }, [t], COM_NOTURNO).filter((a) => a.nivel === 'erro'), []);
});
test('turno sugerido em loja que abre antes das 5h: o dia não passa do limite, medido como na conferência', () => {
  const sugerir = (abre, fecha) => {
    const d = dadosComEscala(); d.escala.turnos = [];
    d.loja = lojaTodosOsDias(abre, fecha);
    return { d, t: turnoSugerido(d, 'p1', 0, COM_NOTURNO) };
  };
  for (const [abre, fecha] of [['04:00', '20:00'], ['03:00', '15:00'], ['00:00', '00:00']]) {
    const { d, t } = sugerir(abre, fecha);
    assert.equal(t.inicio, d.loja.dias[0].abre, `${abre}: começa na abertura`);
    assert.ok(medirTurno(t, COM_NOTURNO).setimos <= 480 * 7, `${abre}: trabalho dentro das 8h`);
    assert.equal(t.inicio % 15, 0); assert.equal(t.fim % 15, 0);
    assert.deepEqual(conferir({ ...d, equipe: [d.equipe[0]] }, [t], COM_NOTURNO).filter((a) => a.nivel === 'erro'), [], abre);
  }
  // Loja de dia: a sugestão de sempre.
  const { t } = sugerir('08:00', '18:00');
  assert.deepEqual([t.inicio, t.fim, t.intervalo], [480, 1020, { inicio: 720, fim: 780 }]);
});
test('mudarTurno cria o turno no dia que não tem', () => {
  const r = mudarTurno(base(), 'p1', 5, { inicio: 480, fim: 720, intervalo: null });
  assert.equal(r.ok, true); assert.equal(r.arredondado, false);
  assert.equal(r.dados.escala.turnos.length, 6);
  assert.deepEqual(r.dados.escala.turnos.at(-1), { pessoaId: 'p1', dia: 5, inicio: 480, fim: 720, intervalo: null, manual: true });
});
test('mudarTurno troca o turno no lugar e arredonda os quatro horários', () => {
  const r = mudarTurno(base(), 'p1', 2, { inicio: 480, fim: 1013, intervalo: { inicio: 727, fim: 781 } });
  assert.equal(r.arredondado, true);
  assert.deepEqual(r.dados.escala.turnos[2], { pessoaId: 'p1', dia: 2, inicio: 480, fim: 1020, intervalo: { inicio: 720, fim: 780 }, manual: true });
  assert.deepEqual([0, 1, 3, 4].map((i) => r.dados.escala.turnos[i]), [0, 1, 3, 4].map((i) => base().escala.turnos[i]));
});
test('recusas: a ordem e as bordas', () => {
  const pedir = (novo, config) => mudarTurno(base(), 'p1', 0, novo, config);
  assert.equal(pedir({ inicio: 480, fim: 0, intervalo: null }).erro, 'noturno-em-breve');
  assert.equal(pedir({ inicio: 1380, fim: 1380, intervalo: null }, COM_NOTURNO).erro, 'fim-antes-do-inicio');
  assert.equal(pedir({ inicio: 270, fim: 720, intervalo: null }).erro, 'noturno-em-breve');
  assert.equal(pedir({ inicio: 300, fim: 1320, intervalo: { inicio: 720, fim: 780 } }).ok, true);
  for (const intervalo of [{ inicio: 480, fim: 540 }, { inicio: 960, fim: 1020 }, { inicio: 780, fim: 720 }, { inicio: 720, fim: 720 }]) {
    assert.equal(pedir({ inicio: 480, fim: 1020, intervalo }).erro, 'intervalo-fora-do-turno', JSON.stringify(intervalo));
  }
  assert.equal(pedir({ inicio: 600, fim: 610, intervalo: null }).erro, 'fim-antes-do-inicio');
});
test('noturno ligado: as horas são de relógio, e a saída na hora da entrada ou antes é do dia seguinte', () => {
  const pedir = (novo, config = COM_NOTURNO) => mudarTurno(base(), 'p1', 0, novo, config);
  const doDia = (r) => r.dados.escala.turnos.find((t) => t.dia === 0);
  const r = pedir({ inicio: 1080, fim: 120, intervalo: null });
  assert.deepEqual([doDia(r).inicio, doDia(r).fim], [1080, 1560]);
  assert.deepEqual(validarDados(r.dados), { ok: true, dados: r.dados });
  for (const fim of [1080, 2520]) assert.deepEqual(pedir({ inicio: 1080, fim, intervalo: null }), { ok: false, erro: 'fim-antes-do-inicio' });
  assert.equal(doDia(pedir({ inicio: 1080, fim: 0, intervalo: null })).fim, 1440);
  assert.equal(doDia(pedir({ inicio: 1080, fim: 1560, intervalo: null })).fim, 1560);   // rascunho que já tem a saída em minutos do turno
  assert.deepEqual(pedir({ inicio: 1080, fim: 120, intervalo: null }, CONFIG), { ok: false, erro: 'noturno-em-breve' });
});
test('noturno ligado: o almoço fica no primeiro momento com a hora dele dentro do turno', () => {
  const pedir = (novo) => mudarTurno(base(), 'p1', 0, novo, COM_NOTURNO);
  const r = pedir({ inicio: 1320, fim: 360, intervalo: { inicio: 120, fim: 180 } });
  assert.deepEqual(r.dados.escala.turnos.find((t) => t.dia === 0), { pessoaId: 'p1', dia: 0, inicio: 1320, fim: 1800, intervalo: { inicio: 1560, fim: 1620 }, manual: true });
  assert.deepEqual(validarDados(r.dados), { ok: true, dados: r.dados });
  assert.deepEqual(pedir({ inicio: 1320, fim: 1800, intervalo: { inicio: 1560, fim: 1620 } }), r);
  for (const intervalo of [{ inicio: 420, fim: 480 }, { inicio: 1320, fim: 1380 }, { inicio: 330, fim: 390 }]) {
    assert.deepEqual(pedir({ inicio: 1320, fim: 360, intervalo }), { ok: false, erro: 'intervalo-fora-do-turno' }, JSON.stringify(intervalo));
  }
});
test('noturno ligado: entrada às 23:45 fica às 23:30, no dia do turno', () => {
  const r = mudarTurno(base(), 'p1', 0, { inicio: 1425, fim: 360, intervalo: null }, COM_NOTURNO);
  assert.equal(r.arredondado, true);
  const t = r.dados.escala.turnos.find((x) => x.dia === 0);
  assert.deepEqual([t.inicio, t.fim], [1410, 1800]);
  assert.deepEqual(validarDados(r.dados), { ok: true, dados: r.dados });
});
test('grade do ajuste: 15 só em loja que entra na noite, com a chave ligada', () => {
  assert.equal(gradeDoAjuste(lojaTodosOsDias('14:00', '23:00'), COM_NOTURNO), 15);
  assert.equal(gradeDoAjuste(lojaTodosOsDias('14:00', '23:00'), CONFIG), 30);
  assert.equal(gradeDoAjuste(lojaTodosOsDias('08:00', '18:00'), COM_NOTURNO), 30);
});
test('noturno ligado, loja que entra na noite: entrada, saída e almoço vão para o quarto de hora', () => {
  const d = base(); d.loja = lojaTodosOsDias('14:00', '23:00');
  const r = mudarTurno(d, 'p1', 0, { inicio: 860, fim: 1370, intervalo: { inicio: 1090, fim: 1150 } }, COM_NOTURNO);
  assert.equal(r.arredondado, true);
  assert.deepEqual(r.dados.escala.turnos.find((t) => t.dia === 0), { pessoaId: 'p1', dia: 0, inicio: 855, fim: 1365, intervalo: { inicio: 1095, fim: 1155 }, manual: true });
});
test('noturno ligado, loja que não entra na noite: continua na meia hora', () => {
  const d = base(); d.loja = lojaTodosOsDias('08:00', '18:00');
  const r = mudarTurno(d, 'p1', 0, { inicio: 500, fim: 1020, intervalo: { inicio: 720, fim: 780 } }, COM_NOTURNO);
  assert.equal(r.arredondado, true);
  assert.equal(r.dados.escala.turnos.find((t) => t.dia === 0).inicio, 510);
});
test('fechamento para o almoço: só para quem passa por cima dele', () => {
  const d = base(); d.loja.almocos = almocosIguais({ inicio: 720, fim: 780 }, 60); d.escala.entradas = assinaturaDasEntradas(d);
  const intervaloDe = (novo) => { const r = mudarTurno(d, 'p1', 0, novo); assert.equal(r.ok, true); return r.dados.escala.turnos.find((t) => t.dia === 0).intervalo; };
  assert.equal(intervaloDe({ inicio: 480, fim: 780, intervalo: null }), null);
  assert.deepEqual(intervaloDe({ inicio: 480, fim: 1020, intervalo: null }), { inicio: 720, fim: 780 });
  assert.deepEqual(intervaloDe({ inicio: 480, fim: 1020, intervalo: { inicio: 420, fim: 480 } }), { inicio: 720, fim: 780 });
});
test('almocoPadrao: no meio do trabalho, na grade', () => {
  const { loja } = dadosComEscala();
  assert.deepEqual(almocoPadrao(loja, 0, 480, 1020), { inicio: 720, fim: 780 });
  assert.deepEqual(almocoPadrao(loja, 0, 480, 870), { inicio: 630, fim: 690 });
  loja.almocos[1].almocoRevezamento = 120;
  assert.deepEqual(almocoPadrao(loja, 1, 480, 1080), { inicio: 720, fim: 840 });
  const a = almocoPadrao(loja, 0, 480, 1080);
  assert.equal(a.fim - a.inicio, 60);
});
test('ajuste: o fechamento do almoço vale só no dia dele', () => {
  const d = dadosComEscala(); d.loja.almocos[0].fechaAlmoco = { inicio: 720, fim: 780 };
  const intervaloDe = (dia) => mudarTurno(d, 'p1', dia, { inicio: 480, fim: 1020, intervalo: { inicio: 600, fim: 660 } })
    .dados.escala.turnos.find((t) => t.pessoaId === 'p1' && t.dia === dia).intervalo;
  assert.deepEqual(intervaloDe(0), { inicio: 720, fim: 780 });
  assert.deepEqual(intervaloDe(1), { inicio: 600, fim: 660 });
});
test('o rascunho do dia é feito de cópias: mexer nele não mexe nos dados', () => {
  const d = base(), copia = structuredClone(d);
  const r = rascunhoDoDia(d, 'p1', 0);
  assert.deepEqual(r, { trabalha: true, inicio: 480, fim: 1020, comAlmoco: true, almoco: { inicio: 720, fim: 780 } });
  r.almoco.inicio = 750; r.almoco.fim = 840; r.inicio = 540;
  assert.deepEqual(d, copia);
  assert.deepEqual(rascunhoDoDia(d, 'p1', 5), { trabalha: false, inicio: 480, fim: 1020, comAlmoco: true, almoco: { inicio: 720, fim: 780 } });
  const curto = base(); curto.escala.turnos.push(turno('p1', 5, '08:00', '12:00'));
  assert.deepEqual(rascunhoDoDia(curto, 'p1', 5), { trabalha: true, inicio: 480, fim: 720, comAlmoco: false, almoco: { inicio: 570, fim: 630 } });
});
test('a tela do ajuste carrega sem DOM', async () => {
  const { abrirAjuste } = await import('../site/js/tela/ajuste.js');
  assert.equal(typeof abrirAjuste, 'function');
});
