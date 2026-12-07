import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entradasSorteadas, FORCADAS } from './apoio/sorteio.js';

const SEMENTES = Array.from({ length: 300 }, (_, i) => i + 1);
const naGrade = (m) => Number.isInteger(m) && m % 30 === 0;

// O que a ferramenta aceita (horário, equipe e opções), mais a faixa diurna quando o noturno está desligado.
const horas = (e, p) => e.jornadas.find((j) => j.id === p.jornadas[0].jornadaId).semanalH;

function assertValidas(e, noturno) {
  const { loja, equipe, opcoes } = e;
  assert.equal(loja.dias.length, 7);
  assert.ok(loja.dias.some((d) => d.aberto), 'nenhum dia aberto');
  loja.dias.forEach((d, w) => {
    assert.ok(naGrade(d.abre) && naGrade(d.fecha) && d.fecha > d.abre, `horário do dia ${w}`);
    assert.ok(Number.isInteger(d.pessoas) && d.pessoas >= 1 && d.pessoas <= 4, `pessoas do dia ${w}`);
    if (!d.aberto) return;
    if (!noturno) assert.ok(d.abre >= 300 && d.fecha <= 1320, `dia ${w} fora de 05:00-22:00`);
    const seguinte = loja.dias[(w + 1) % 7];
    if (d.fecha > 1440 && seguinte.aberto) assert.ok(d.fecha - 1440 <= seguinte.abre, `madrugada do dia ${w}`);
    for (const p of d.picos) {
      assert.ok(naGrade(p.inicio) && naGrade(p.fim) && d.abre <= p.inicio && p.inicio < p.fim && p.fim <= d.fecha, `pico do dia ${w}`);
      assert.ok(p.pessoas > d.pessoas, `pico do dia ${w} sem gente a mais`);
      assert.ok(p.pessoas <= 30, `pico do dia ${w} acima do limite de pessoas`);
    }
  });
  assert.equal(loja.almocos.length, 7);
  for (const { fechaAlmoco, almocoRevezamento } of loja.almocos) {
    if (fechaAlmoco) {
      const { inicio, fim } = fechaAlmoco;
      assert.ok(naGrade(inicio) && naGrade(fim) && fim - inicio >= 60 && fim - inicio <= 120, 'fechamento de almoço');
    }
    assert.ok([60, 90, 120].includes(almocoRevezamento), 'revezamento');
  }
  assert.ok(equipe.length >= 1 && equipe.length <= 30, 'tamanho da equipe');
  equipe.forEach((p, i) => {
    assert.equal(p.id, 'p' + (i + 1));
    assert.ok(Number.isInteger(horas(e, p)) && horas(e, p) >= 4 && horas(e, p) <= 40, `carga de ${p.id}`);
    assert.ok(p.naoPode.every((w) => Number.isInteger(w) && w >= 0 && w <= 6), `naoPode de ${p.id}`);
    assert.ok(p.folgaPreferida === null || (p.folgaPreferida >= 0 && p.folgaPreferida <= 6), `folgaPreferida de ${p.id}`);
    assert.equal(typeof p.naoTrabalhaNoite, 'boolean');
  });
  assert.ok(equipe.some((p) => !p.foraDaEscala), 'ninguém na escala');
  assert.ok(['2026-12-14', '2027-11-29', '2027-12-13'].includes(opcoes.primeiraSemana));
  assert.equal(typeof opcoes.domingoComercio, 'boolean');
  assert.equal(typeof opcoes.convencao, 'boolean');
}

for (const noturno of [false, true]) {
  test(`sorteio ${noturno ? 'noturno' : 'diurno'}: entradas válidas e repetíveis`, () => {
    for (const s of SEMENTES) {
      const e = entradasSorteadas(s, { noturno });
      assertValidas(e, noturno);
      assert.deepEqual(entradasSorteadas(s, { noturno }), e, `semente ${s}`);
    }
  });
}

test('sorteio diurno: as duas formas de loja e as cinco situações forçadas aparecem', () => {
  const todas = SEMENTES.map((s) => entradasSorteadas(s));
  assert.ok(todas.some((e) => e.loja.horarioPorDia) && todas.some((e) => !e.loja.horarioPorDia));
  const abertos = (e) => [0, 1, 2, 3, 4, 5, 6].filter((w) => e.loja.dias[w].aberto);
  const situacoes = {
    'mesmo-nao-pode': (e) => abertos(e).some((w) => e.equipe.every((p) => p.naoPode.includes(w))),
    'dia-de-2h': (e) => abertos(e).some((w) => e.loja.dias[w].fecha - e.loja.dias[w].abre === 120),
    'carga-4': (e) => e.equipe.every((p) => horas(e, p) === 4),
    'pico-maior-que-a-equipe': (e) => e.loja.dias.some((d) => d.picos.some((p) => p.pessoas > e.equipe.length)),
    'equipe-de-1': (e) => e.equipe.length === 1,
  };
  // A semente 25 * (k + 1) é a que o sorteio força na situação FORCADAS[k].
  FORCADAS.forEach((nome, k) => assert.ok(situacoes[nome](todas[25 * (k + 1) - 1]), nome));
});

// A situação forçada "pico maior que a equipe" cai nas sementes 100 + 125k; com equipe de 30 o pico passaria do limite.
test('pico maior que a equipe, sem passar do limite de pessoas', () => {
  for (let s = 100; s <= 2000; s += 125) for (const noturno of [false, true]) {
    const e = entradasSorteadas(s, { noturno }), pico = Math.max(...e.loja.dias.flatMap((d) => d.picos.map((p) => p.pessoas)));
    assert.ok(pico > e.equipe.length && pico <= 30, `semente ${s}${noturno ? ' noturna' : ''}: pico ${pico}, equipe ${e.equipe.length}`);
  }
});

// 29/11/2027: as duas primeiras semanas valem 42h e as duas últimas o limite menor (virada em 16/12/2027).
test('sorteio: o período que atravessa a virada do limite aparece', () => {
  for (const noturno of [false, true]) {
    const datas = new Set(SEMENTES.map((s) => entradasSorteadas(s, { noturno }).opcoes.primeiraSemana));
    assert.deepEqual([...datas].sort(), ['2026-12-14', '2027-11-29', '2027-12-13']);
  }
});

test('sorteio noturno: loja 24 horas, fechamento depois da meia-noite e quem não trabalha à noite', () => {
  const todas = SEMENTES.map((s) => entradasSorteadas(s, { noturno: true }));
  const abertos = (e) => e.loja.dias.filter((d) => d.aberto);
  assert.ok(todas.some((e) => abertos(e).every((d) => d.abre === 0 && d.fecha === 1440)), 'loja 24 horas');
  assert.ok(todas.some((e) => abertos(e).some((d) => d.fecha > 1440)), 'fecha depois da meia-noite');
  assert.ok(todas.some((e) => e.equipe.some((p) => p.naoTrabalhaNoite)), 'não trabalha à noite');
});
