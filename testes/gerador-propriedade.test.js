import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../site/js/config.js';
import { entradasSorteadas } from './apoio/sorteio.js';
import { movimentoFacil, jornadaDoDia, dentroDoHorario, trabalhoMinimo } from './apoio/movimentos.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { medirTurno } from '../site/js/motor/tempo.js';
import { cargaEfetivaMin } from '../site/js/motor/limites.js';

// Grade de 30 minutos (a saída fora da grade só no dia de 8h24 = 3528 sétimos), turno mínimo de 4h
// (ou o dia de funcionamento inteiro, quando ele é menor), dentro do horário, pessoa na escala.
function assertTurnoNaGrade(t, e) {
  const { gradeMin, turnoMinimoMin } = CONFIG.limites;
  const texto = JSON.stringify(t), naGrade = (m) => m % gradeMin === 0;
  const p = e.equipe.find((x) => x.id === t.pessoaId);
  assert.ok(p && !p.foraDaEscala, `pessoa fora da escala: ${texto}`);
  assert.ok(naGrade(t.inicio) && (naGrade(t.fim) || medirTurno(t).setimos === 3528), `fora da grade: ${texto}`);
  if (t.intervalo) assert.ok(naGrade(t.intervalo.inicio) && naGrade(t.intervalo.fim), `intervalo fora da grade: ${texto}`);
  const trabalho = t.fim - t.inicio - (t.intervalo ? t.intervalo.fim - t.intervalo.inicio : 0);
  assert.ok(trabalhoMinimo(trabalho, jornadaDoDia(e.loja, t.dia % 7), turnoMinimoMin), `turno curto: ${texto}`);
  assert.ok(dentroDoHorario(t, e.loja), `fora do horário: ${texto}`);
}

const N = Number(process.env.SORTEIOS ?? 500);
for (let s = 1; s <= N; s++) test(`sorteio ${s}`, () => {
  const e = entradasSorteadas(s), turnos = gerarEscala(e);
  assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
  for (const p of e.equipe) for (let sem = 0; sem < 4; sem++) {
    const feito = turnos.filter((t) => t.pessoaId === p.id && Math.floor(t.dia / 7) === sem)
      .reduce((soma, t) => soma + medirTurno(t).setimos, 0);
    assert.ok(feito <= cargaEfetivaMin(p, e.opcoes, sem) * 7, `${p.id}, semana ${sem}`);
  }
  assert.deepEqual(gerarEscala(e), turnos);
  assert.equal(movimentoFacil(e, turnos), null, 'sobrou cobertura fácil');
  for (const t of turnos) assertTurnoNaGrade(t, e);   // apoio do arquivo, descrito acima
});
