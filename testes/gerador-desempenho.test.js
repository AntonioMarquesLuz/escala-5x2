import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, entradas, lojaTodosOsDias, pessoa } from './apoio/fixtures.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';

const trinta = () => Array.from({ length: 30 }, (_, i) => pessoa('p' + (i + 1)));

test('30 pessoas, loja aberta todos os dias, em menos de 300 ms', () => {
  const e = entradas(lojaTodosOsDias('07:00', '21:00', 6), trinta());
  gerarEscala(e);
  const tempos = Array.from({ length: 5 }, () => { const t0 = performance.now(); gerarEscala(e); return performance.now() - t0; })
    .sort((a, b) => a - b);
  assert.ok(tempos[2] < (process.env.CI ? 1500 : 300), `${tempos[2]} ms`);
});

test('farmácia 24 horas, 30 pessoas, em menos de 300 ms', () => {
  const e = entradas(lojaTodosOsDias('00:00', '00:00', 6), trinta());
  gerarEscala(e, COM_NOTURNO);
  const tempos = Array.from({ length: 5 }, () => { const t0 = performance.now(); gerarEscala(e, COM_NOTURNO); return performance.now() - t0; })
    .sort((a, b) => a - b);
  assert.ok(tempos[2] < (process.env.CI ? 1500 : 300), `${tempos[2]} ms`);
});
