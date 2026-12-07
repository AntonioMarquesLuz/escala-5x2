import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { calcularCobertura } from '../site/js/motor/cobertura.js';
import { folgasDaPessoa } from '../site/js/motor/folgas.js';
import { lojaDoAtalho, lojaTodosOsDias, pessoa, entradas } from './apoio/fixtures.js';
import { almocosIguais } from '../site/js/dados/formato.js';

const CENARIOS = [   // nome, loja, equipe, falta esperada nas 4 semanas, em minutos
  ['Loja, equipe de 1',       lojaDoAtalho('loja'),       1, 4 * 14 * 60],
  ['Loja, equipe de 2',       lojaDoAtalho('loja'),       2, 4 * 2 * 60],
  ['Loja, equipe de 3',       lojaDoAtalho('loja'),       3, 0],
  ['Mercadinho, equipe de 3', lojaDoAtalho('mercadinho'), 3, 180],
  ['Padaria, equipe de 3',    lojaDoAtalho('padaria'),    3, 180],
  ['Escritório, equipe de 2', lojaDoAtalho('escritorio'), 2, 0],
];
const domingosDeFolga = (e, turnos) => e.equipe.map((p) => [6, 13, 20, 27]
  .filter((d) => folgasDaPessoa(turnos.filter((t) => t.pessoaId === p.id), p).conta[d]).length);
const repartidos = (domingos) => assert.ok(Math.max(...domingos) - Math.min(...domingos) <= 1, `domingos de folga repartidos: ${domingos}`);

// A repartição do domingo (prioridade 4, garantia 4) vale com a opção "domingo no comércio" ligada ou desligada.
for (const domingoComercio of [true, false]) for (const [nome, loja, n, esperada] of CENARIOS) test(`${nome}, domingo no comércio ${domingoComercio ? 'ligado' : 'desligado'}`, () => {
  const e = entradas(loja, Array.from({ length: n }, (_, i) => pessoa('p' + (i + 1))), { domingoComercio });
  const turnos = gerarEscala(e);
  assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
  const falta = calcularCobertura(loja, turnos).faltaTotalMin;
  assert.ok(falta <= esperada + 4 * 120, `falta ${falta}, esperada ${esperada}`);
  if (nome.startsWith('Escritório')) assert.equal(falta, 0);
  repartidos(domingosDeFolga(e, turnos));
  assert.deepEqual(gerarEscala(e), turnos, 'mesma entrada, mesma escala');
});
// Casos medidos na revisão com a opção desligada: 1, 2, 0, 0, 4, 0 e 2, 1, 0, 0, 4, 0, 0, 4 domingos de folga.
for (const domingoComercio of [true, false]) for (const [loja, n] of [[lojaDoAtalho('mercadinho', 2), 6], [lojaTodosOsDias('08:00', '18:00', 3), 8]])
  test(`domingos repartidos entre ${n} pessoas iguais, domingo no comércio ${domingoComercio ? 'ligado' : 'desligado'}`, () => {
    const e = entradas(loja, Array.from({ length: n }, (_, i) => pessoa('p' + (i + 1))), { domingoComercio });
    repartidos(domingosDeFolga(e, gerarEscala(e)));
  });
// Opção desligada, equipe mista: a repartição fica entre pessoas de mesma disponibilidade (prioridade 4) e não troca
// quem cobre o domingo por quem tem carga menor (prioridade 2). Repartindo entre todos, a falta era 60 e 720.
for (const [cargas, esperada] of [[[9, 40, 40, 40], 0], [[20, 40, 40], 480]])
  test(`domingo no comércio desligado, cargas ${cargas}: a repartição não aumenta a falta`, () => {
    const loja = lojaTodosOsDias('08:00', '18:00');
    const e = entradas(loja, cargas.map((carga, i) => pessoa('p' + (i + 1), { carga })), { domingoComercio: false });
    const turnos = gerarEscala(e);
    assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
    assert.ok(calcularCobertura(loja, turnos).faltaTotalMin <= esperada, `falta ${calcularCobertura(loja, turnos).faltaTotalMin}, esperada ${esperada}`);
    repartidos(domingosDeFolga(e, turnos).filter((_, i) => cargas[i] === 40));
  });
// Prioridade 2: o sábado curto não fica sem gente enquanto a semana sobra (Loja que fecha das 12h às 14h, pede 2, equipe de 3).
test('Loja que fecha para o almoço, pede 2, equipe de 3: o sábado é coberto com dias que sobram na semana', () => {
  const loja = { ...lojaDoAtalho('loja', 2), almocos: almocosIguais({ inicio: 720, fim: 840 }, 60) };
  const e = entradas(loja, [pessoa('p1'), pessoa('p2'), pessoa('p3')]), turnos = gerarEscala(e);
  assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
  assert.equal(calcularCobertura(loja, turnos).faltaTotalMin, 0);
});
