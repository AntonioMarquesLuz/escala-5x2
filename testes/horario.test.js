import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../site/js/config.js';
import { COM_NOTURNO } from './apoio/fixtures.js';
import { dadosVazios } from '../site/js/dados/formato.js';
import { aplicarAtalho } from '../site/js/dados/loja.js';
import { lerHora, diasDiferemDaSegunda, atalhoApagaAjuste } from '../site/js/tela/horario.js';

const campo = (value) => ({ value });

test('a mesma hora não faz nada e não mexe no campo', () => {
  for (const [texto, antigo] of [['08:00', 480], ['01:00', 1500]]) for (const terminou of [false, true]) {
    const c = campo(texto);
    assert.equal(lerHora(c, antigo, terminou, CONFIG), null);
    assert.equal(c.value, texto);
  }
});
test('campo vazio: a hora antiga só volta quando a pessoa terminou', () => {
  const c = campo('');
  assert.equal(lerHora(c, 480, false, CONFIG), null);
  assert.equal(c.value, '');
  assert.equal(lerHora(c, 480, true, CONFIG), null);
  assert.equal(c.value, '08:00');
});
test('hora fora da grade só é arredondada quando a pessoa terminou', () => {
  const c = campo('08:07');
  assert.equal(lerHora(c, 480, false, CONFIG), null);
  assert.equal(c.value, '08:07');
  assert.deepEqual(lerHora(c, 480, true, CONFIG), { valor: 480, mudou: true });
});
test('hora da grade é aceita na hora', () => {
  assert.deepEqual(lerHora(campo('08:30'), 480, false, CONFIG), { valor: 510, mudou: false });
  assert.deepEqual(lerHora(campo('08:30'), 480, true, CONFIG), { valor: 510, mudou: false });
});
test('diasDiferemDaSegunda: só terça a sexta contam, horas e picos', () => {
  const dia = () => ({ aberto: true, abre: 480, fecha: 1080, pessoas: 1, picos: [] });
  const dias = Array.from({ length: 7 }, dia);
  assert.equal(diasDiferemDaSegunda(dias), false);
  dias[5].abre = 540; // sábado e domingo não são copiados
  assert.equal(diasDiferemDaSegunda(dias), false);
  dias[3].fecha = 1020;
  assert.equal(diasDiferemDaSegunda(dias), true);
  dias[3].fecha = 1080; dias[4].picos.push({ inicio: 720, fim: 780, pessoas: 2 });
  assert.equal(diasDiferemDaSegunda(dias), true);
});
test('a faixa permitida não é assunto de lerHora', () =>
  assert.deepEqual(lerHora(campo('01:00'), 480, false, CONFIG), { valor: 60, mudou: false }));
test('atalhoApagaAjuste: só pergunta quando o toque apagaria horas feitas à mão', () => {
  for (const config of [CONFIG, COM_NOTURNO]) {
    const ids = config.atalhos.map((a) => a.id);
    const vazia = () => dadosVazios().loja;
    for (const id of ids) assert.equal(atalhoApagaAjuste(vazia(), id, config), false, `loja nova, ${id}`);
    for (const de of ids) {
      const semana = aplicarAtalho(vazia(), de, config);
      for (const para of ids) assert.equal(atalhoApagaAjuste(semana, para, config), false, `${de} para ${para}`);
    }
    const feita = aplicarAtalho(vazia(), 'loja', config);
    feita.dias[2].fecha -= 30; // um dia ajustado à mão
    assert.equal(atalhoApagaAjuste(feita, 'loja', config), true);
    assert.equal(atalhoApagaAjuste(feita, 'mercadinho', config), true);
    const aberta = vazia(); aberta.dias[6].aberto = true; // dia aberto à mão
    assert.equal(atalhoApagaAjuste(aberta, 'padaria', config), true);
    const alvo = aplicarAtalho(vazia(), 'padaria', config);
    alvo.dias.forEach((d) => { d.pessoas = 3; d.picos = [{ inicio: 600, fim: 660, pessoas: 2 }]; }); // pessoas e picos não contam
    assert.equal(atalhoApagaAjuste(alvo, 'padaria', config), false);
  }
});
