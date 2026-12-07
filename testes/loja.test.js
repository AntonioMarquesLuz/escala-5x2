import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lojaTodosOsDias, lojaDoAtalho, COM_NOTURNO } from './apoio/fixtures.js';
import { almocosIguais, dadosVazios } from '../site/js/dados/formato.js';
import {
  aplicarAtalho, arredondarNaGrade, validarLoja, erroDoAlmoco, lojaTemNoturno, lojaVazia, opcoesDoHorario,
} from '../site/js/dados/loja.js';

test('o atalho preenche só o horário', () => {
  const loja = lojaTodosOsDias('08:00', '18:00', 3), salao = aplicarAtalho(loja, 'salao');
  assert.equal(salao.dias[0].aberto, false);
  assert.deepEqual([salao.dias[1].abre, salao.dias[1].fecha, salao.dias[1].pessoas], [540, 1140, 3]);
});
test('com o noturno desligado o Restaurante fecha às 22h', () => {
  assert.equal(aplicarAtalho(dadosVazios().loja, 'restaurante').dias[1].fecha, 1320);
  assert.equal(aplicarAtalho(dadosVazios().loja, 'restaurante', COM_NOTURNO).dias[1].fecha, 1380);
});
test('horário fora da grade vai para a meia hora mais próxima', () => {
  assert.deepEqual(arredondarNaGrade(487), { valor: 480, mudou: true });
  assert.deepEqual(arredondarNaGrade(495), { valor: 510, mudou: true });
  assert.deepEqual(arredondarNaGrade(510), { valor: 510, mudou: false });
});
test('almoço por dia: cada dia aberto é conferido; dia fechado não', () => {
  const l = lojaDoAtalho('loja'); l.almocoPorDia = true;
  l.almocos[1].fechaAlmoco = { inicio: 720, fim: 750 }; l.almocos[3].fechaAlmoco = { inicio: 720, fim: 870 };
  l.almocos[6].fechaAlmoco = { inicio: 720, fim: 730 };
  assert.deepEqual(validarLoja(l), [{ dia: 1, erro: 'almoco-curto' }, { dia: 3, erro: 'almoco-longo' }]);
});
test('validações do horário', () => {
  const erros = (mudar, config) => { const l = lojaTodosOsDias('08:00', '18:00'); mudar(l); return validarLoja(l, config).map((e) => e.erro); };
  assert.deepEqual(erros((l) => l.dias.forEach((d) => { d.aberto = false; })), ['nenhum-dia-aberto']);
  assert.deepEqual(erros((l) => { l.dias[0].fecha = 480; }), ['fecha-antes-de-abrir']);
  assert.deepEqual(erros((l) => { l.dias[0].picos = [{ inicio: 420, fim: 540, pessoas: 2 }]; }), ['pico-fora-do-horario']);
  assert.deepEqual(erros((l) => { l.almocos = almocosIguais({ inicio: 720, fim: 750 }, 60); }), ['almoco-curto']);
  assert.deepEqual(erros((l) => { l.almocos = almocosIguais({ inicio: 720, fim: 870 }, 60); }), ['almoco-longo']);
  assert.deepEqual(erros((l) => { l.dias[0].fecha = 1380; }), ['noturno-em-breve']);
  assert.deepEqual(erros((l) => { l.dias[0].fecha = 1380; }, COM_NOTURNO), []);
  assert.deepEqual(erros((l) => { l.dias[0].fecha = 1440 + 510; }, COM_NOTURNO), ['invade-o-dia-seguinte']);   // fecha 08:30, a terça abre 08:00
});
test('o que a chave do noturno esconde', () => {
  assert.deepEqual(opcoesDoHorario(), { minimo: 300, maximo: 1320, aberta24h: false, depoisDaMeiaNoite: false });
  assert.deepEqual(opcoesDoHorario(COM_NOTURNO), { minimo: 0, maximo: 1440, aberta24h: true, depoisDaMeiaNoite: true });
});

test('o atalho não muda a loja recebida', () => {
  const loja = lojaTodosOsDias('08:00', '18:00', 3), antes = structuredClone(loja);
  const nova = aplicarAtalho(loja, 'salao');
  assert.deepEqual(loja, antes);
  assert.notEqual(nova, loja);
  assert.notEqual(nova.dias[1], loja.dias[1]);
});
test('o atalho liga o horário por dia só quando segunda a sexta diferem', () => {
  assert.equal(aplicarAtalho(dadosVazios().loja, 'restaurante').horarioPorDia, true);
  assert.equal(aplicarAtalho(dadosVazios().loja, 'loja').horarioPorDia, false);
});
test('atalho desconhecido dá erro', () => assert.throws(() => aplicarAtalho(dadosVazios().loja, 'nada'), Error));
test('arredonda 23h59 para meia-noite', () => assert.deepEqual(arredondarNaGrade(1439), { valor: 1440, mudou: true }));
test('erros de dias diferentes, em ordem', () => {
  const l = lojaTodosOsDias('08:00', '18:00');
  l.dias[0].fecha = 480; l.dias[2].picos = [{ inicio: 420, fim: 540, pessoas: 2 }];
  assert.deepEqual(validarLoja(l), [{ dia: 0, erro: 'fecha-antes-de-abrir' }, { dia: 2, erro: 'pico-fora-do-horario' }]);
});
test('erro do almoço', () => {
  assert.equal(erroDoAlmoco(null), null);
  assert.equal(erroDoAlmoco({ inicio: 720, fim: 780 }), null);
  assert.equal(erroDoAlmoco({ inicio: 780, fim: 720 }), 'almoco-curto');
});
test('loja com horário noturno e loja vazia', () => {
  const l = lojaTodosOsDias('08:00', '18:00');
  assert.equal(lojaTemNoturno(l), false);
  l.dias[0].fecha = 1380; assert.equal(lojaTemNoturno(l), true);
  const m = lojaTodosOsDias('08:00', '18:00'); m.dias[0].abre = 240; assert.equal(lojaTemNoturno(m), true);
  assert.equal(lojaVazia(dadosVazios().loja), true);
  assert.equal(lojaVazia(lojaDoAtalho('loja')), false);
});
test('fechar depois da meia-noite com o noturno desligado dá noturno-em-breve', () => {
  const l = lojaTodosOsDias('08:00', '18:00'); l.dias[0].fecha = 1500;
  assert.deepEqual(validarLoja(l), [{ dia: 0, erro: 'noturno-em-breve' }]);
});
