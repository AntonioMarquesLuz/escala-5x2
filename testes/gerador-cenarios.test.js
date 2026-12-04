import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { calcularCobertura } from '../site/js/motor/cobertura.js';
import { folgasDaPessoa } from '../site/js/motor/folgas.js';
import { lojaDoAtalho, pessoa, entradas } from './apoio/fixtures.js';

const CENARIOS = [   // nome, loja, equipe, falta esperada nas 4 semanas, em minutos
  ['Loja, equipe de 1',       lojaDoAtalho('loja'),       1, 4 * 14 * 60],
  ['Loja, equipe de 2',       lojaDoAtalho('loja'),       2, 4 * 2 * 60],
  ['Loja, equipe de 3',       lojaDoAtalho('loja'),       3, 0],
  ['Mercadinho, equipe de 3', lojaDoAtalho('mercadinho'), 3, 180],
  ['Padaria, equipe de 3',    lojaDoAtalho('padaria'),    3, 180],
  ['Escritório, equipe de 2', lojaDoAtalho('escritorio'), 2, 0],
];
for (const [nome, loja, n, esperada] of CENARIOS) test(nome, () => {
  const e = entradas(loja, Array.from({ length: n }, (_, i) => pessoa('p' + (i + 1))));
  const turnos = gerarEscala(e);
  assert.deepEqual(conferir(e, turnos).filter((a) => a.nivel === 'erro'), []);
  const falta = calcularCobertura(loja, turnos).faltaTotalMin;
  assert.ok(falta <= esperada + 4 * 120, `falta ${falta}, esperada ${esperada}`);
  if (nome.startsWith('Escritório')) assert.equal(falta, 0);
  const domingos = e.equipe.map((p) => [6, 13, 20, 27]
    .filter((d) => folgasDaPessoa(turnos.filter((t) => t.pessoaId === p.id), p).conta[d]).length);
  assert.ok(Math.max(...domingos) - Math.min(...domingos) <= 1, 'domingos de folga repartidos');
  assert.deepEqual(gerarEscala(e), turnos, 'mesma entrada, mesma escala');
});
