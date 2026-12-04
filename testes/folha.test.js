import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALTURA, MARGEM, FONTE_MIN_PX, alturaDaFolha, linhasPorParte, partirEmPartes } from '../site/js/saidas/folha.js';
import { amostra } from '../site/js/saidas/amostra.js';

test('folha de 6 pessoas sai numa imagem só', () => {
  const partes = partirEmPartes(amostra(6));
  assert.equal(partes.length, 1); assert.equal(partes[0].parte, null);
});
test('folha de 25 pessoas sai em partes, com cada pessoa uma vez e o cabeçalho repetido', () => {
  const folha = amostra(25), partes = partirEmPartes(folha);
  assert.ok(partes.length >= 2);
  assert.deepEqual(partes.flatMap((p) => p.linhas.map((l) => l.nome)), folha.linhas.map((l) => l.nome));
  partes.forEach((p, i) => {
    assert.deepEqual(p.parte, { n: i + 1, de: partes.length });
    assert.deepEqual(p.colunas, folha.colunas); assert.equal(p.periodo, folha.periodo);
  });
});
test('toda parte cabe na folha com a letra mínima', () => {
  for (const p of partirEmPartes(amostra(30, { noturno: true }))) assert.ok(alturaDaFolha(p) <= ALTURA - 2 * MARGEM);
});
test('a letra mínima não fica abaixo de 8 pt a 200 pontos por polegada', () => assert.ok(FONTE_MIN_PX >= 23));
test('a linha de hora noturna tira espaço', () => {
  assert.ok(linhasPorParte(amostra(30, { noturno: true })) < linhasPorParte(amostra(30)));
});
