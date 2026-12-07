import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../site/js/config.js';
import { entradasSorteadas } from './apoio/sorteio.js';
import { COM_NOTURNO } from './apoio/fixtures.js';
import { movimentoFacil, jornadaDoDia, dentroDoHorario, trabalhoMinimo } from './apoio/movimentos.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { medirTurno } from '../site/js/motor/tempo.js';
import { cargaEfetivaMin } from '../site/js/motor/limites.js';
import { dadosVazios, validarDados } from '../site/js/dados/formato.js';

// Grade de 30 minutos (a saída fora da grade só no dia de 8h24 = 3528 sétimos; com o noturno ligado,
// uma ponta no quarto de hora num turno com hora noturna), turno mínimo de 4h
// (ou o dia de funcionamento inteiro, quando ele é menor), dentro do horário, pessoa na escala.
function assertTurnoNaGrade(t, e, config = CONFIG) {
  const { gradeMin, turnoMinimoMin } = config.limites;
  const texto = JSON.stringify(t), naGrade = (m) => m % gradeMin === 0;
  const p = e.equipe.find((x) => x.id === t.pessoaId);
  assert.ok(p && !p.foraDaEscala, `pessoa fora da escala: ${texto}`);
  const m = medirTurno(t, config), quarto = (x) => x % 30 === 15;
  const naMeiaHora = naGrade(t.inicio) && (naGrade(t.fim) || m.setimos === 3528);
  const comUmQuarto = config.noturno && m.reduzidosMin > 0
    && ((quarto(t.inicio) && naGrade(t.fim)) || (naGrade(t.inicio) && quarto(t.fim)));
  assert.ok(naMeiaHora || comUmQuarto, `fora da grade: ${texto}`);
  if (t.intervalo) assert.ok(naGrade(t.intervalo.inicio) && naGrade(t.intervalo.fim), `intervalo fora da grade: ${texto}`);
  const trabalho = t.fim - t.inicio - (t.intervalo ? t.intervalo.fim - t.intervalo.inicio : 0);
  assert.ok(trabalhoMinimo(trabalho, jornadaDoDia(e.loja, t.dia % 7), turnoMinimoMin), `turno curto: ${texto}`);
  assert.ok(dentroDoHorario(t, e.loja), `fora do horário: ${texto}`);
  assert.ok(t.inicio < 1440, `começa depois da meia-noite do seu dia: ${texto}`);   // §7.4: o turno é do dia em que começa
}

// A escala gerada é uma que o aparelho consegue guardar.
const guardavel = (e, turnos) =>
  validarDados({ ...dadosVazios(), loja: e.loja, equipe: e.equipe, opcoes: e.opcoes, jornadas: e.jornadas, escala: { entradas: '', turnos } }).ok;

const N = Number(process.env.SORTEIOS ?? 500);
for (let s = 1; s <= N; s++) test(`sorteio ${s}`, () => {
  const e = entradasSorteadas(s), turnos = gerarEscala(e);
  assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
  for (const p of e.equipe) for (let sem = 0; sem < 4; sem++) {
    const feito = turnos.filter((t) => t.pessoaId === p.id && Math.floor(t.dia / 7) === sem)
      .reduce((soma, t) => soma + medirTurno(t).setimos, 0);
    assert.ok(feito <= cargaEfetivaMin(p, e, sem) * 7, `${p.id}, semana ${sem}`);
  }
  assert.deepEqual(gerarEscala(e), turnos);
  assert.equal(movimentoFacil(e, turnos), null, 'sobrou cobertura fácil');
  for (const t of turnos) assertTurnoNaGrade(t, e);   // apoio do arquivo, descrito acima
  assert.ok(guardavel(e, turnos), 'o formato recusa a escala');
});

// O sorteio noturno inclui loja 24 horas, fechamento depois da meia-noite e quem não trabalha à noite.
const NN = Number(process.env.SORTEIOS_NOTURNOS ?? 200);
for (let s = 1; s <= NN; s++) test(`sorteio noturno ${s}`, () => {
  const e = entradasSorteadas(s, { noturno: true }), turnos = gerarEscala(e, COM_NOTURNO);
  assert.deepEqual(conferir(e, turnos, COM_NOTURNO).filter((a) => a.nivel === 'erro'), []);
  for (const p of e.equipe) for (let sem = 0; sem < 4; sem++) {
    const feito = turnos.filter((t) => t.pessoaId === p.id && Math.floor(t.dia / 7) === sem)
      .reduce((soma, t) => soma + medirTurno(t, COM_NOTURNO).setimos, 0);
    assert.ok(feito <= cargaEfetivaMin(p, e, sem, COM_NOTURNO) * 7, `${p.id}, semana ${sem}`);
  }
  assert.deepEqual(gerarEscala(e, COM_NOTURNO), turnos);
  assert.equal(movimentoFacil(e, turnos, COM_NOTURNO), null, 'sobrou cobertura fácil');
  for (const t of turnos) assertTurnoNaGrade(t, e, COM_NOTURNO);
  assert.ok(guardavel(e, turnos), 'o formato recusa a escala');
});
