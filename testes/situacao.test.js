import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala, lojaDoAtalho, pessoa } from './apoio/fixtures.js';
import { assinaturaDasEntradas, dadosVazios, escalaDesatualizada } from '../site/js/dados/formato.js';
import { gerar, situacaoDaEscala } from '../site/js/dados/situacao.js';
import { virarFolga } from '../site/js/dados/ajuste.js';

const dia14 = new Date(2026, 11, 14, 9);
test('equipe vazia, ou toda fora da escala, não gera', () => {
  const d = dadosVazios(); d.loja = lojaDoAtalho('loja');
  assert.equal(situacaoDaEscala(d, dia14).porQueNao, 'equipe-vazia');
  d.equipe = [pessoa('p1', { foraDaEscala: true })];
  assert.equal(situacaoDaEscala(d, dia14).porQueNao, 'equipe-vazia');
});
test('noturno desligado: a loja com horário entre 22h e 5h fica guardada e com gerar bloqueado', () => {
  const d = dadosComEscala(); d.loja.dias[0].fecha = 1380; d.escala.entradas = assinaturaDasEntradas(d);
  const antes = structuredClone(d), s = situacaoDaEscala(d, dia14);
  assert.equal(s.podeGerar, false); assert.equal(s.porQueNao, 'noturno-suspenso');
  assert.equal(s.podeSair, false); assert.deepEqual(s.bloqueios, ['noturno-suspenso']);
  assert.deepEqual(d, antes);
  assert.equal(situacaoDaEscala(d, dia14, COM_NOTURNO).porQueNao, null);
});
test('escala desatualizada: não ajusta, não sai, só gera de novo', () => {
  const d = dadosComEscala(); d.equipe[0].carga = 30;
  const s = situacaoDaEscala(d, dia14);
  assert.deepEqual([s.desatualizada, s.podeAjustar, s.podeSair, s.podeGerar], [true, false, false, true]);
  assert.deepEqual(s.bloqueios, ['desatualizada']);
});
test('erro bloqueia a saída; falta de gente não', () => {
  const d = dadosComEscala();                               // Loja com 2 pessoas: tem aviso de cobertura
  const s = situacaoDaEscala(d, dia14);
  assert.ok(s.achados.some((a) => a.regra === 'falta-cobertura')); assert.equal(s.podeSair, true);
  const comAlmoco = d.escala.turnos.find((t) => t.intervalo); comAlmoco.fim = comAlmoco.inicio + 630;   // 9h30 de trabalho
  const s2 = situacaoDaEscala(d, dia14);
  assert.equal(s2.podeSair, false); assert.deepEqual(s2.bloqueios, ['erro']);
});
test('quem volta semanas depois: a escala continua valendo e a semana sugerida é a de hoje', () => {
  const s = situacaoDaEscala(dadosComEscala(), new Date(2027, 0, 20, 21));   // quarta, 20/01/2027, à noite
  assert.deepEqual([s.temEscala, s.podeSair, s.primeiraSemanaNoPassado], [true, true, true]);
  assert.equal(s.semanaSugerida, '2027-01-25');
});
test('gerar guarda a assinatura e descarta os ajustes manuais', () => {
  const d = dadosComEscala(); d.escala.turnos[0].manual = true;
  assert.equal(situacaoDaEscala(d, dia14).temAjusteManual, true);
  const novo = gerar(d);
  assert.equal(escalaDesatualizada(novo), false); assert.equal(novo.escala.turnos.some((t) => t.manual), false);
});
test('lembra de salvar a cópia quando a equipe mudou depois da última', () => {
  const d = dadosComEscala(); d.equipeAlteradaEm = '2026-12-14T10:00:00'; d.copiaSalvaEm = '2026-12-13T10:00:00';
  assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, true);
  d.copiaSalvaEm = '2026-12-14T11:00:00'; assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, false);
});

test('loja com erro não gera', () => {
  const d = dadosComEscala(); d.loja.dias.forEach((x) => { x.aberto = false; });
  const s = situacaoDaEscala(d, dia14);
  assert.equal(s.porQueNao, 'loja-invalida'); assert.equal(s.podeGerar, false);
});
test('sem escala: nada sai e nada se ajusta', () => {
  const d = dadosVazios(); d.loja = lojaDoAtalho('loja'); d.equipe = [pessoa('p1')];
  const s = situacaoDaEscala(d, dia14);
  for (const campo of ['temEscala', 'desatualizada', 'podeAjustar', 'podeSair', 'temAjusteManual', 'primeiraSemanaNoPassado', 'lembrarDeSalvarCopia'])
    assert.equal(s[campo], false, campo);
  assert.deepEqual(s.achados, []); assert.deepEqual(s.bloqueios, []);
  assert.equal(s.podeGerar, true); assert.equal(s.semanaSugerida, '2026-12-14');
});
test('cópia nunca salva lembra; equipe nunca mexida depois da cópia não lembra', () => {
  const d = dadosComEscala();
  assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, true);
  d.copiaSalvaEm = '2026-12-14T11:00:00.000Z';
  assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, false);
});
test('escala guardada com as entradas mudadas não derruba a situação', () => {
  const mudancas = {
    'segunda fechada': (d) => { d.loja.dias[0].aberto = false; },
    'todos os dias das 10h às 15h': (d) => { d.loja.dias.forEach((x) => { x.abre = 600; x.fecha = 900; }); },
    'p1 fora da escala': (d) => { d.equipe[0].foraDaEscala = true; },
    'as duas pessoas fora da escala': (d) => { d.equipe.forEach((p) => { p.foraDaEscala = true; }); },
    'p1 não pode seg, ter e qua': (d) => { d.equipe[0].naoPode = [0, 1, 2]; },
    'sete dias fechados': (d) => { d.loja.dias.forEach((x) => { x.aberto = false; }); },
    'loja fecha para o almoço': (d) => { d.loja.fechaAlmoco = { inicio: 720, fim: 780 }; },
    'outra primeira semana': (d) => { d.opcoes.primeiraSemana = '2027-01-04'; },
    'convenção ligada': (d) => { d.opcoes.convencao = true; },
    'terceira pessoa sem nome': (d) => { d.equipe.push(pessoa('p3', { nome: '' })); },
    'pico na terça': (d) => { d.loja.dias[1].picos.push({ inicio: 720, fim: 840, pessoas: 3 }); },
  };
  for (const [nome, mudar] of Object.entries(mudancas)) {
    const d = dadosComEscala(); mudar(d);
    assert.doesNotThrow(() => situacaoDaEscala(d, dia14), nome);
    assert.equal(situacaoDaEscala(d, dia14).desatualizada, true, nome);
  }
});
test('situacaoDaEscala e gerar não mudam os dados recebidos', () => {
  const d = dadosComEscala(), antes = structuredClone(d);
  situacaoDaEscala(d, dia14); gerar(d);
  assert.deepEqual(d, antes);
});
test('a tela do passo Escala carrega sem DOM', async () => {
  assert.equal(typeof (await import('../site/js/tela/passo-escala.js')).montar, 'function');
});
test('folga feita à mão conta como ajuste manual, e gerar tira a marca', () => {
  const d = dadosComEscala();
  const dia = d.escala.turnos.find((t) => t.pessoaId === 'p1').dia;
  const f = virarFolga(d, 'p1', dia);
  assert.equal(f.escala.turnos.some((t) => t.manual), false);
  assert.equal(situacaoDaEscala(f, dia14).temAjusteManual, true);
  assert.equal('ajustada' in gerar(f).escala, false);
  assert.equal(situacaoDaEscala(gerar(f), dia14).temAjusteManual, false);
});
