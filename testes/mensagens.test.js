import { test } from 'node:test';
import assert from 'node:assert/strict';
import './apoio/fixtures.js';
import { CONFIG } from '../site/js/config.js';
import { textoDaFalta, textoDoErro, textoDoArredondamento } from '../site/js/tela/mensagens.js';

test('texto da falta de gente', () => {
  assert.equal(textoDaFalta({ inicio: 660, fim: 900, faltam: 1 }), 'Falta 1 pessoa das 11h às 15h');
  assert.equal(textoDaFalta({ inicio: 690, fim: 900, faltam: 2 }), 'Faltam 2 pessoas das 11h30 às 15h');
  assert.equal(textoDaFalta({ inicio: 1320, fim: 1560, faltam: 1 }), 'Falta 1 pessoa das 22h às 2h');
});
test('as horas 0h e 1h pedem "da" e "à"', () => {
  assert.equal(textoDaFalta({ inicio: 1380, fim: 1500, faltam: 1 }), 'Falta 1 pessoa das 23h à 1h');
  assert.equal(textoDaFalta({ inicio: 60, fim: 300, faltam: 3 }), 'Faltam 3 pessoas da 1h às 5h');
  assert.equal(textoDaFalta({ inicio: 1320, fim: 1440, faltam: 1 }), 'Falta 1 pessoa das 22h à 0h');
});
test('os textos dos erros', () => {
  const esperado = {
    'nenhum-dia-aberto': 'a loja precisa abrir em pelo menos um dia',
    'fecha-antes-de-abrir': 'o fechamento precisa ser depois da abertura',
    'invade-o-dia-seguinte': 'o fechamento depois da meia-noite precisa acontecer antes da abertura do dia seguinte',
    'pico-fora-do-horario': 'a faixa de pico precisa ficar dentro do horário do dia',
    'almoco-curto': 'o fechamento para o almoço precisa ter pelo menos 1h',
    'almoco-longo': 'fechamento de mais de 2h não é aceito: a CLT pede acordo escrito para intervalo maior',
    'noturno-em-breve': 'horário noturno chega numa próxima atualização',
    'equipe-acima-do-limite': 'a equipe pode ter no máximo 30 pessoas',
  };
  for (const [codigo, texto] of Object.entries(esperado)) assert.equal(textoDoErro(codigo, CONFIG), texto, codigo);
});
test('texto do arredondamento', () =>
  assert.equal(textoDoArredondamento(510), 'horário arredondado para 08:30: a escala trabalha de meia em meia hora'));
