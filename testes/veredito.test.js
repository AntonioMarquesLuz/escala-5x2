import test from 'node:test';
import assert from 'node:assert/strict';
import { contaDaSemana, fraseDeDecisao } from '../site/js/motor/veredito.js';

for (const [min, frase] of [
  [0,    'sua equipe cobre o horário'],
  [22.5, 'falta pequena: 23min por semana'],
  [0.25, 'falta pequena: 1min por semana'],
  [120,  'falta pequena: 2h por semana'],
  [239,  'falta pequena: 3h59 por semana'],
  [240,  'faltam 4h por semana: equivale a uma pessoa de meio período'],
  [1080, 'faltam 18h por semana: equivale a uma pessoa de meio período'],
  [1800, 'faltam 30h por semana: equivale a uma pessoa de meio período'],
  [1830, 'faltam 30h30 por semana: equivale a 0,8 pessoa em tempo integral'],
  [2400, 'faltam 40h por semana: equivale a 1 pessoa em tempo integral'],
  [4200, 'faltam 70h por semana: equivale a 1,8 pessoa em tempo integral'],
  [6000, 'faltam 100h por semana: equivale a 2,5 pessoas em tempo integral'],
]) test(`${min} min por semana`, () => assert.equal(fraseDeDecisao(min), frase));

test('a conta da semana: pede, cabe e falta', () => {
  const horas = { pedidoMin: 3240, cobertoMin: 2400, faltaMin: 840 };
  assert.equal(contaDaSemana(horas, 3), 'A loja pede 54h por semana; com 3 pessoas cabem 40h; faltam 14h.');
  assert.equal(contaDaSemana(horas, 1), 'A loja pede 54h por semana; com 1 pessoa cabem 40h; faltam 14h.');
});
test('a conta da semana arredonda para minutos inteiros e a falta fecha com os dois números', () => {
  // 3247,5 -> 3248 (54h08); 2400 (40h); falta = 848 (14h08), nunca "54h7.5"
  assert.equal(contaDaSemana({ pedidoMin: 3247.5, cobertoMin: 2400, faltaMin: 847.5 }, 2), 'A loja pede 54h08 por semana; com 2 pessoas cabem 40h; faltam 14h08.');
  assert.doesNotMatch(contaDaSemana({ pedidoMin: 3247.5, cobertoMin: 2392.5 }, 2), /\d\.\d/);
});
