import test from 'node:test';
import assert from 'node:assert/strict';
import { fraseSemErro } from '../site/js/tela/passo-escala.js';
import { formatarMinutos } from '../site/js/motor/tempo.js';

const base = 'Nenhuma regra da CLT foi quebrada nas quatro semanas.';

test('sem falta de gente, só diz que nenhuma regra foi quebrada', () => {
  assert.equal(fraseSemErro(0), base);
});

test('com falta de gente, diz quantas horas e que não impede imprimir', () => {
  assert.equal(fraseSemErro(780),
    `${base} Mas ficaram ${formatarMinutos(780)} sem gente suficiente; veja os avisos amarelos em cada dia. Isso não impede imprimir.`);
});
