import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diasEntre, segundaPadrao, segundaEmCurso, dataDoDia, feriadosDoPeriodo, isoDe, somarDias, rotuloDoDia, periodoDaSemana }
  from '../site/js/motor/calendario.js';

// rodam em fuso negativo (Brasil; na publicação, TZ=America/Belem)
test('segunda à noite ainda é a semana de hoje: data local, não UTC', () => {
  assert.equal(segundaPadrao(new Date(2026, 11, 14, 22, 30)), '2026-12-14');
});
test('de terça em diante, a próxima segunda', () => assert.equal(segundaPadrao(new Date(2026, 11, 15, 9, 0)), '2026-12-21'));
test('domingo às 23h59, a segunda de amanhã', () => assert.equal(segundaPadrao(new Date(2026, 11, 13, 23, 59)), '2026-12-14'));
test('semana em curso de um domingo à noite', () => assert.equal(segundaEmCurso(new Date(2026, 11, 20, 23, 30)), '2026-12-14'));
test('a primeira escala contém o Natal e o Ano-Novo', () => {
  assert.equal(dataDoDia('2026-12-14', 11), '2026-12-25');
  assert.equal(dataDoDia('2026-12-14', 18), '2027-01-01');
  assert.deepEqual(feriadosDoPeriodo('2026-12-14'), [11, 18]);
});
test('isoDe e somarDias', () => {
  assert.equal(isoDe(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(somarDias('2026-12-30', 3), '2027-01-02');
  assert.equal(somarDias('2027-03-01', -1), '2027-02-28');
});
test('rótulo do dia e período da semana', () => {
  assert.deepEqual(rotuloDoDia('2026-12-14', 0), { curto: 'Seg', longo: 'Segunda', data: '14/12' });
  assert.deepEqual(rotuloDoDia('2026-12-14', 12), { curto: 'Sáb', longo: 'Sábado', data: '26/12' });
  assert.equal(rotuloDoDia('2026-12-14', 6).curto, 'Dom');
  assert.deepEqual(periodoDaSemana('2026-12-14', 0),
    { inicio: '14/12', fim: '20/12', inicioCompleto: '14/12/2026', fimCompleto: '20/12/2026' });
  assert.equal(periodoDaSemana('2026-12-14', 3).fimCompleto, '10/01/2027');
});
test('diasEntre: dias de uma data local até a outra, negativo se for para trás', () => {
  assert.equal(diasEntre('2026-12-14', '2026-12-28'), 14);
  assert.equal(diasEntre('2026-12-28', '2026-12-14'), -14);
  assert.equal(diasEntre('2027-02-22', '2027-03-01'), 7);
});
