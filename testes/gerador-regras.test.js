import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { calcularCobertura } from '../site/js/motor/cobertura.js';
import { folgasDaPessoa } from '../site/js/motor/folgas.js';
import { medirTurno } from '../site/js/motor/tempo.js';
import { CONFIG } from '../site/js/config.js';
import { almocosIguais } from '../site/js/dados/formato.js';
import { lojaTodosOsDias, lojaDoAtalho, pessoa, entradas, comLeitura, COM_NOTURNO } from './apoio/fixtures.js';

const equipe = (n, extras = {}) => Array.from({ length: n }, (_, i) => pessoa('p' + (i + 1), extras['p' + (i + 1)]));
// Gera e confere: em todos os testes, a conferência não devolve erro.
function gerar(e) {
  const turnos = gerarEscala(e);
  assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
  return turnos;
}
const daPessoa = (turnos, id) => turnos.filter((t) => t.pessoaId === id);
const semanas = [0, 1, 2, 3];
const SEIS_CENARIOS = [
  [lojaDoAtalho('loja'), 1], [lojaDoAtalho('loja'), 2], [lojaDoAtalho('loja'), 3],
  [lojaDoAtalho('mercadinho'), 3], [lojaDoAtalho('padaria'), 3], [lojaDoAtalho('escritorio'), 2],
];

// Garantia 5 (§8.2): com gente igual ao pedido, os almoços se revezam e a loja não fica sem ninguém.
for (const n of [2, 3]) test(`almoço em revezamento: loja que pede ${n}, com ${n} pessoas, nunca fica vazia num dia com duas ou mais`, () => {
  const e = entradas(lojaDoAtalho('loja', n), equipe(n)), turnos = gerar(e);
  for (const { dia, faltas } of calcularCobertura(e.loja, turnos).dias) {
    if (turnos.filter((t) => t.dia === dia).length < 2) continue;
    assert.deepEqual(faltas.filter((f) => f.faltam === n), [], `dia ${dia}`);
  }
});
// Cobertura fácil (§8.3): o turno novo da melhoria, entre os que cobrem os mesmos minutos, vai para onde falta mais
// gente. Loja que pede 3 com 3 pessoas: no dia 14 o turno de 4h de p1 fica das 18h às 22h, quando a loja estaria vazia
// (contando só os minutos com falta, ficava das 8h às 12h, com outras duas já lá, e a loja vazia das 19h30 às 22h).
test('melhoria: o turno novo vai para onde falta mais gente e a loja não fica vazia', () => {
  const loja = { ...lojaTodosOsDias('08:00', '22:00', 3), almocos: almocosIguais({ inicio: 720, fim: 810 }, 60) };
  const turnos = gerar(entradas(loja, [20, 40, 40].map((carga, i) => pessoa('p' + (i + 1), { carga }))));
  const { dias } = calcularCobertura(loja, turnos);
  assert.deepEqual(dias[14].faltas.filter((f) => f.faltam === 3), []);
  const vazia = dias.reduce((s, d) => s + d.faltas.filter((f) => f.faltam === 3).reduce((x, f) => x + f.fim - f.inicio, 0), 0);
  assert.ok(vazia <= 5010, `minutos com a loja vazia: ${vazia}`);
});

test('repouso semanal: no máximo 5 dias com turno por semana', () => {
  const turnos = gerar(entradas(lojaTodosOsDias('08:00', '18:00'), equipe(1)));
  for (const s of semanas) assert.ok(turnos.filter((t) => Math.floor(t.dia / 7) === s).length <= 5, `semana ${s}`);
});

test('descanso em volta da folga: duas folgas válidas em toda semana, na padaria', () => {
  const e = entradas(lojaDoAtalho('padaria'), equipe(3));
  const turnos = gerar(e);
  for (const p of e.equipe) {
    const { folgasPorSemana } = folgasDaPessoa(daPessoa(turnos, p.id), p);
    for (const s of semanas) assert.ok(folgasPorSemana[s] >= 2, `${p.id}, semana ${s}: ${folgasPorSemana[s]}`);
  }
});

test('limite do dia e da semana: 8 horas por dia e 40 horas por semana', () => {
  const e = entradas(lojaTodosOsDias('07:00', '21:00', 3), equipe(2));
  const turnos = gerar(e);
  for (const t of turnos) assert.ok(medirTurno(t).setimos <= 3360);
  for (const p of e.equipe) for (const s of semanas) {
    const soma = daPessoa(turnos, p.id).filter((t) => Math.floor(t.dia / 7) === s).reduce((x, t) => x + medirTurno(t).setimos, 0);
    assert.ok(soma <= 16800, `${p.id}, semana ${s}: ${soma}`);
  }
});

test('convenção: 8h24 por dia e 42 horas só para tempo integral, e só enquanto vale o limite de 42h', () => {
  const time = [pessoa('p1'), pessoa('p2'), pessoa('p3', { carga: 30 })];
  const e = entradas(lojaTodosOsDias('07:00', '21:00', 3), time, { convencao: true });
  const turnos = gerar(e);
  for (const id of ['p1', 'p2']) for (const s of semanas) {
    const daSemana = daPessoa(turnos, id).filter((t) => Math.floor(t.dia / 7) === s);
    assert.deepEqual(daSemana.map((t) => medirTurno(t).setimos), [3528, 3528, 3528, 3528, 3528], `${id}, semana ${s}`);
  }
  for (const s of semanas) {
    const daSemana = daPessoa(turnos, 'p3').filter((t) => Math.floor(t.dia / 7) === s);
    for (const t of daSemana) assert.ok(medirTurno(t).setimos <= 3360);
    assert.ok(daSemana.reduce((x, t) => x + medirTurno(t).setimos, 0) <= 12600, `semana ${s}`);
  }
  const depois = gerar(entradas(lojaTodosOsDias('07:00', '21:00', 3), time, { convencao: true, primeiraSemana: '2027-12-13' }));
  for (const t of depois) assert.ok(medirTurno(t).setimos <= 3360);
});

test('11 horas entre o fim de um turno e o começo do seguinte', () => {
  const e = entradas(lojaDoAtalho('mercadinho'), equipe(2));
  const turnos = gerar(e);
  for (const p of e.equipe) {
    const meus = daPessoa(turnos, p.id).map((t) => ({ a: t.dia * 1440 + t.inicio, b: t.dia * 1440 + t.fim })).sort((x, y) => x.a - y.a);
    for (let i = 1; i < meus.length; i++) assert.ok(meus[i].a - meus[i - 1].b >= 660, `${p.id}: ${meus[i].a - meus[i - 1].b}`);
  }
});

test('almoço da duração da loja acima de 6 horas e nenhum trecho acima de 6 horas', () => {
  for (const almoco of [60, 90]) {
    const loja = { ...lojaDoAtalho('mercadinho'), almocos: almocosIguais(null, almoco) };
    const turnos = gerar(entradas(loja, equipe(3)));
    for (const t of turnos) {
      const m = medirTurno(t);
      if (m.setimos > 2520) assert.equal(t.intervalo && t.intervalo.fim - t.intervalo.inicio, almoco);
      for (const trecho of m.trechos) assert.ok(trecho.setimos <= 2520);
    }
  }
});

test('loja que fecha para o almoço: o fechamento é o intervalo de quem o atravessa', () => {
  const loja = { ...lojaTodosOsDias('08:00', '18:00'), almocos: almocosIguais({ inicio: 720, fim: 780 }, 60) };
  const turnos = gerar(entradas(loja, equipe(2)));
  assert.ok(turnos.length > 0);
  for (const t of turnos) {
    if (t.inicio < 720 && t.fim > 780) assert.deepEqual(t.intervalo, { inicio: 720, fim: 780 });
    for (const trecho of medirTurno(t).trechos) assert.ok(trecho.fim <= 720 || trecho.inicio >= 780, `dia ${t.dia}`);
  }
});

test('o gerador usa o almoço de cada dia', () => {
  const loja = lojaDoAtalho('mercadinho', 2);
  loja.almocos[5] = { fechaAlmoco: null, almocoRevezamento: 120 }; loja.almocos[6] = { fechaAlmoco: null, almocoRevezamento: 120 };
  loja.almocos[2] = { fechaAlmoco: { inicio: 720, fim: 810 }, almocoRevezamento: 60 };
  const e = entradas(loja, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => pessoa(id)));
  const turnos = gerarEscala(e);
  for (const t of turnos.filter((x) => x.intervalo)) {
    if (t.dia % 7 === 2 && t.intervalo.inicio === 720) assert.equal(t.intervalo.fim, 810, `dia ${t.dia}`);
    else assert.equal(t.intervalo.fim - t.intervalo.inicio, t.dia % 7 >= 5 ? 120 : 60, `dia ${t.dia}`);
  }
  assert.ok(turnos.some((t) => t.dia % 7 === 5 && t.intervalo), 'sábado com almoço');
  for (const t of turnos.filter((x) => x.dia % 7 === 2)) {
    for (const trecho of medirTurno(t).trechos) assert.ok(trecho.fim <= 720 || trecho.inicio >= 810, `dia ${t.dia}`);
  }
  assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
});

// Turno com intervalo só acima de 6 horas de trabalho (Súmula 118 do TST): quem trabalha até 6h fica de um lado do
// fechamento, e sem fechamento não tem almoço próprio.
test('almoço só em turno de mais de 6 horas de trabalho, com e sem fechamento', () => {
  const equipe = [30, 20, 30, 40].map((carga, i) => pessoa('p' + (i + 1), { carga }));
  const lojas = [{ ...lojaTodosOsDias('08:00', '18:00', 2), almocos: almocosIguais({ inicio: 720, fim: 780 }, 60) }, lojaTodosOsDias('08:00', '20:00', 2)];
  // Com o noturno ligado, também uma loja que entra na noite: o trabalho é medido pela hora convertida.
  for (const cfg of [CONFIG, COM_NOTURNO]) for (const loja of cfg.noturno ? [...lojas, lojaTodosOsDias('18:00', '06:00', 2)] : lojas) {
    const e = entradas(loja, equipe), turnos = gerarEscala(e, cfg);
    assert.ok(turnos.length > 0);
    assert.deepEqual(conferir(e, turnos, cfg).filter((a) => a.nivel === 'erro'), []);
    const medida = (t) => (cfg.leituras.intervaloPelaHoraConvertida ? medirTurno(t, cfg).setimos : medirTurno(t, cfg).relogioMin * 7);
    const curtos = turnos.filter((t) => t.intervalo && medida(t) <= cfg.limites.seguidasMaxMin * 7);
    assert.deepEqual(curtos, [], `${cfg.noturno ? 'noturno' : 'diurno'}, fechamento: ${!!loja.almocos[0].fechaAlmoco}, abre: ${loja.dias[0].abre}`);
  }
});

test('domingo no comércio: ninguém trabalha três domingos seguidos', () => {
  const e = entradas(lojaDoAtalho('mercadinho'), equipe(3));
  const turnos = gerar(e);
  for (const p of e.equipe) {
    const dias = new Set(daPessoa(turnos, p.id).map((t) => t.dia));
    assert.ok(![6, 13, 20].every((d) => dias.has(d)), p.id);
    assert.ok(![13, 20, 27].every((d) => dias.has(d)), p.id);
  }
});

test('dias seguidos: no máximo 6, nos seis cenários e numa loja de meio período', () => {
  const casos = [...SEIS_CENARIOS.map(([loja, n]) => entradas(loja, equipe(n))),
    entradas(lojaTodosOsDias('08:00', '12:00'), [pessoa('p1', { carga: 20 }), pessoa('p2', { carga: 20 })])];
  for (const e of casos) {
    const turnos = gerar(e);
    for (const p of e.equipe) {
      const dias = new Set(daPessoa(turnos, p.id).map((t) => t.dia));
      let seguidos = 0;
      for (let d = 0; d < 28; d++) {
        seguidos = dias.has(d) ? seguidos + 1 : 0;
        assert.ok(seguidos <= 6, `${p.id}, dia ${d}`);
      }
    }
  }
});

test('dia em que não pode: nenhum turno nesse dia da semana', () => {
  const turnos = gerar(entradas(lojaDoAtalho('mercadinho'), equipe(3, { p1: { naoPode: [2, 6] } })));
  assert.deepEqual(daPessoa(turnos, 'p1').filter((t) => t.dia % 7 === 2 || t.dia % 7 === 6), []);
});

test('folga preferida atendida quando não custa cobertura', () => {
  const turnos = gerar(entradas(lojaDoAtalho('loja'), equipe(3, { p2: { folgaPreferida: 2 } })));
  assert.deepEqual(daPessoa(turnos, 'p2').filter((t) => t.dia % 7 === 2), []);
});

test('turno mínimo de 4 horas, salvo o dia de funcionamento menor', () => {
  const loja = lojaDoAtalho('loja');
  loja.dias[5] = { ...loja.dias[5], fecha: 600 };
  const turnos = gerar(entradas(loja, [pessoa('p1'), pessoa('p2', { carga: 4 })]));
  for (const t of turnos) {
    const trabalho = medirTurno(t).setimos / 7;
    if (t.dia % 7 === 5) assert.equal(trabalho, 120, `dia ${t.dia}`);
    else assert.ok(trabalho >= 240, `dia ${t.dia}: ${trabalho}`);
  }
  for (const s of semanas) assert.ok(daPessoa(turnos, 'p2').filter((t) => Math.floor(t.dia / 7) === s).length <= 1);
});

test('equipe inteira indisponível na segunda: nenhum turno e a falta do dia inteiro', () => {
  const e = entradas(lojaDoAtalho('mercadinho'), equipe(2, { p1: { naoPode: [0] }, p2: { naoPode: [0] } }));
  const turnos = gerar(e);
  assert.deepEqual(turnos.filter((t) => t.dia % 7 === 0), []);
  const { dias } = calcularCobertura(e.loja, turnos);
  for (const d of [0, 7, 14, 21]) assert.equal(dias[d].faltaMin, 840);
});

test('pico maior que a equipe não impede a escala', () => {
  const loja = lojaDoAtalho('loja');
  loja.dias = loja.dias.map((d) => (d.aberto ? { ...d, picos: [{ inicio: 660, fim: 900, pessoas: 4 }] } : d));
  assert.ok(gerar(entradas(loja, equipe(2))).length > 0);
});

test('fora da escala: a pessoa não recebe turno', () => {
  const turnos = gerar(entradas(lojaDoAtalho('loja'), equipe(3, { p3: { foraDaEscala: true } })));
  assert.deepEqual(daPessoa(turnos, 'p3'), []);
  assert.ok(turnos.length > 0);
});

test('grade de 30 minutos nos seis cenários', () => {
  for (const [loja, n] of SEIS_CENARIOS) {
    for (const t of gerar(entradas(loja, equipe(n)))) {
      const pontos = [t.inicio, t.fim, ...(t.intervalo ? [t.intervalo.inicio, t.intervalo.fim] : [])];
      assert.ok(pontos.every((m) => m % 30 === 0), JSON.stringify(t));
    }
  }
});

test('independência: o gerador não importa a conferência nem as folgas', () => {
  const pasta = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js', 'motor', 'gerador');
  const arquivos = readdirSync(pasta).filter((a) => a.endsWith('.js'));
  assert.deepEqual(arquivos.sort(), ['dias.js', 'index.js', 'melhoria.js', 'turnos.js', 'valida.js']);
  for (const a of arquivos) {
    const texto = readFileSync(join(pasta, a), 'utf8');
    assert.doesNotMatch(texto, /import[^;]*(conferencia|folgas)\.js/, a);
  }
});

test('sem ninguém na escala, devolve []', () => {
  const loja = lojaTodosOsDias('08:00', '18:00');
  assert.deepEqual(gerarEscala(entradas(loja, [])), []);
  const fora = [pessoa('p1', { foraDaEscala: true }), pessoa('p2', { foraDaEscala: true })];
  assert.deepEqual(gerarEscala(entradas(loja, fora)), []);
});

test('leitura em zero: o gerador não quebra e a escala passa na conferência', () => {
  for (const chave of ['descansoFolgaHoras', 'maxDiasSeguidos']) {
    const cfg = comLeitura(chave, 0);
    const e = entradas(lojaTodosOsDias('07:00', '21:00', 2), equipe(5));
    const turnos = gerarEscala(e, cfg);
    assert.ok(turnos.length > 0, chave);
    assert.deepEqual(conferir(e, turnos, cfg).filter((a) => a.nivel === 'erro'), [], chave);
  }
});

test('não pode: o turno não entra no dia seguinte', () => {
  // Loja só aos domingos, 18:00 até 02:00 do dia seguinte; o dia depois do dia 27 conta como segunda.
  const domingoNoturno = () => {
    const loja = lojaTodosOsDias('18:00', '02:00');
    for (let w = 0; w <= 5; w++) loja.dias[w].aberto = false;
    return loja;
  };
  const com = gerarEscala(entradas(domingoNoturno(), [pessoa('p1', { naoPode: [0] })]));
  assert.ok(com.length > 0);
  assert.ok(com.every((t) => t.fim <= 1440), JSON.stringify(com.filter((t) => t.fim > 1440)));
  const controle = gerarEscala(entradas(domingoNoturno(), [pessoa('p1')]));
  assert.ok(controle.some((t) => t.fim > 1440));
});

test('troca de jornada na semana 3: o gerador respeita a jornada de cada semana', () => {
  const p1 = pessoa('p1', { jornadas: [{ desde: null, jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j20', rodizio: 0 }] });
  const e = entradas(lojaTodosOsDias('08:00', '20:00', 2), [p1, pessoa('p2'), pessoa('p3')]);
  assert.deepEqual(e.jornadas.map((j) => [j.id, j.semanalH]), [['j1', 40], ['j20', 20]]);
  const turnos = gerarEscala(e);
  const naSemana = (s) => turnos.filter((t) => t.pessoaId === 'p1' && Math.floor(t.dia / 7) === s).reduce((x, t) => x + medirTurno(t).setimos, 0);
  assert.ok(naSemana(0) > 1200 * 7);
  for (const s of [2, 3]) assert.ok(naSemana(s) <= 1200 * 7, `semana ${s}`);
  const limites = conferir(e, turnos).filter((a) => a.nivel === 'erro' && ['limite-semanal', 'limite-diario'].includes(a.regra));
  assert.deepEqual(limites, []);
});
