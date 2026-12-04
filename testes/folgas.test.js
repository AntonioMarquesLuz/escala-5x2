import { test } from 'node:test';
import assert from 'node:assert/strict';
import { folgasDaPessoa } from '../site/js/motor/folgas.js';
import { pessoa, turno, COM_NOTURNO, comLeitura } from './apoio/fixtures.js';

const A = ['11:00', '12:00'], F = ['14:00', '15:00'];
test('34 horas não bastam: a terça não conta', () => {
  const r = folgasDaPessoa([turno('p1', 0, '11:00', '20:00', F), turno('p1', 2, '06:00', '15:00', A)], pessoa('p1'));
  assert.equal(r.rotulos[1], 'sem-turno'); assert.equal(r.conta[1], false);
  assert.deepEqual(r.semDescanso, [{ dia: 1, horasLivresMin: 2040, faltouMin: 60 }]);
});
test('35 horas bastam', () => {
  const r = folgasDaPessoa([turno('p1', 0, '11:00', '20:00', F), turno('p1', 2, '07:00', '16:00', ['12:00', '13:00'])], pessoa('p1'));
  assert.equal(r.rotulos[1], 'folga');
});
test('dois dias pedem 59 horas: com 58, só o primeiro conta', () => {
  const r = folgasDaPessoa([turno('p1', 3, '12:00', '21:00', ['15:00', '16:00']), turno('p1', 6, '07:00', '16:00', ['12:00', '13:00'])], pessoa('p1'));
  assert.deepEqual(r.rotulos.slice(3, 7), ['trabalho', 'folga', 'sem-turno', 'trabalho']);
  assert.deepEqual(r.semDescanso, [{ dia: 5, horasLivresMin: 3480, faltouMin: 60 }]);
});
test('quem sai às 2h de domingo e volta segunda às 13h teve o domingo de folga', () => {
  const r = folgasDaPessoa([turno('p1', 5, '18:00', '02:00', ['21:00', '22:00']), turno('p1', 7, '13:00', '21:00', ['16:00', '17:00'])], pessoa('p1'), COM_NOTURNO);
  assert.equal(r.conta[6], true);
});
test('antes do primeiro turno e depois do último não há limite', () => {
  assert.deepEqual(folgasDaPessoa([turno('p1', 10, '08:00', '12:00')], pessoa('p1')).folgasPorSemana, [7, 6, 7, 7]);
});
test('dia em que a pessoa não pode mantém o rótulo', () => {
  const r = folgasDaPessoa([], pessoa('p1', { naoPode: [2] }));
  assert.equal(r.rotulos[2], 'nao-pode'); assert.equal(r.conta[2], true);
});
test('chave em zero desliga a regra', () => {
  const r = folgasDaPessoa([turno('p1', 0, '11:00', '20:00', F), turno('p1', 2, '06:00', '15:00', A)], pessoa('p1'), comLeitura('descansoFolgaHoras', 0));
  assert.equal(r.conta[1], true);
});
