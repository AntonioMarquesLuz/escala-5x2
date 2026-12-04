import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, lojaTodosOsDias, pessoa, turno } from './apoio/fixtures.js';
import { opcoesDoHorario, aplicarAtalho } from '../site/js/dados/loja.js';
import { mostraCampoDaNoite } from '../site/js/dados/equipe.js';
import { dadosVazios, assinaturaDasEntradas, validarDados } from '../site/js/dados/formato.js';
import { situacaoDaEscala } from '../site/js/dados/situacao.js';

// A configuração de referência dos testes tem o noturno desligado.
const hoje = new Date(2026, 11, 14, 9);
test('desligado: nada entre 22h e 5h entra pela tela', () => {
  assert.deepEqual(opcoesDoHorario(), { minimo: 300, maximo: 1320, aberta24h: false, depoisDaMeiaNoite: false });
  assert.equal(mostraCampoDaNoite(lojaTodosOsDias('18:00', '02:00')), false);
  assert.equal(aplicarAtalho(dadosVazios().loja, 'restaurante').dias[1].fecha, 1320);
});
test('desligado depois de ligado: suspende, não corta nem apaga; religado, volta', () => {
  const d = dadosVazios(); d.loja = lojaTodosOsDias('18:00', '02:00'); d.opcoes.primeiraSemana = '2026-12-14';
  d.equipe = [pessoa('p1'), pessoa('p2'), pessoa('p3')];
  d.escala = { entradas: assinaturaDasEntradas(d),          // escala feita à mão, para não depender do gerador noturno
    turnos: [0, 1, 2, 3, 4].map((dia) => turno('p1', dia, '18:00', '02:00', ['21:00', '22:00'])) };
  const antes = structuredClone(d), s = situacaoDaEscala(d, hoje);
  assert.deepEqual([s.podeGerar, s.podeAjustar, s.podeSair], [false, false, false]);
  assert.deepEqual(s.bloqueios, ['noturno-suspenso']);
  assert.deepEqual(d, antes);
  assert.equal(validarDados(d).ok, true);                   // a cópia com horário noturno também não é recusada
  const religado = situacaoDaEscala(d, hoje, COM_NOTURNO);
  assert.deepEqual([religado.podeGerar, religado.podeAjustar, religado.podeSair], [true, true, true]);
});
