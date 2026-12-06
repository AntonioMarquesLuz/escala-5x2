import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALTURA, MARGEM, FONTE_MIN_PX, alturaDaFolha, alturaDaPessoa, folhaDaSemana, linhasDoTexto, partirEmPartes } from '../site/js/saidas/folha.js';
import { amostra } from './apoio/folha-amostra.js';
import { montarSemana } from '../site/js/motor/apresentacao.js';
import { lojaTodosOsDias, pessoa, entradas, turno, escalaFeitaAMao } from './apoio/fixtures.js';

test('folha de 6 pessoas sai numa imagem só', () => {
  const partes = partirEmPartes(amostra(6));
  assert.equal(partes.length, 1); assert.equal(partes[0].parte, null);
});
test('folha de 25 pessoas sai em partes, com cada pessoa uma vez e o cabeçalho repetido', () => {
  const folha = amostra(25), partes = partirEmPartes(folha);
  assert.ok(partes.length >= 2);
  assert.deepEqual(partes.flatMap((p) => p.linhas.map((l) => l.nome)), folha.linhas.map((l) => l.nome));
  partes.forEach((p, i) => {
    assert.deepEqual(p.parte, { n: i + 1, de: partes.length });
    assert.deepEqual(p.colunas, folha.colunas); assert.equal(p.periodo, folha.periodo);
  });
});
test('toda parte cabe na folha, com nomes longos, loja longa e hora noturna', () => {
  for (const folha of [amostra(30, { noturno: true, nomesLongos: true, lojaLonga: true }), amostra(30)]) {
    const partes = partirEmPartes(folha);
    for (const p of partes) assert.ok(alturaDaFolha(p) <= ALTURA - 2 * MARGEM);
    assert.deepEqual(partes.flatMap((p) => p.linhas.map((l) => l.nome)), folha.linhas.map((l) => l.nome));
  }
});
test('a letra mínima não fica abaixo de 8 pt a 200 pontos por polegada', () => assert.ok(FONTE_MIN_PX >= 23));
test('a linha de hora noturna e os nomes longos tiram espaço', () => {
  const pessoas = (f) => partirEmPartes(f)[0].linhas.length;
  assert.ok(pessoas(amostra(30, { noturno: true })) < pessoas(amostra(30)));
  assert.ok(pessoas(amostra(30, { nomesLongos: true })) < pessoas(amostra(30)));
});
test('sem hora noturna e com nomes curtos, cabem 15 pessoas', () => {
  assert.equal(partirEmPartes(amostra(15)).length, 1);
  assert.equal(partirEmPartes(amostra(16)).length, 2);
});
test('poucas pessoas ganham linhas mais altas; muitas, a altura de hoje', () => {
  assert.ok(alturaDaPessoa(6) > alturaDaPessoa(15)); assert.equal(alturaDaPessoa(15), 68);
});
test('linhasDoTexto nunca corta', () => {
  const m = (t) => t.length * 10; // 10 px por letra
  assert.deepEqual(linhasDoTexto('Maria Aparecida dos Santos', 160, 23, m), ['Maria Aparecida', 'dos Santos']);
  assert.deepEqual(linhasDoTexto('Supercalifragilístico', 50, 23, m), ['Supercalifragilístico']);
});

const { entradas: e, turnos } = escalaFeitaAMao('07:00', '21:00');
const s0 = montarSemana(e, turnos, 0), s1 = montarSemana(e, turnos, 1);
test('a folha nova: título, período e dias em duas partes', () => {
  const f = folhaDaSemana('Mercadinho', s0, 0);
  assert.equal(f.titulo, 'Escala da semana 1'); assert.equal(f.periodo, '14/12 a 20/12/2026');
  assert.deepEqual(f.colunas[0], { dia: 'SEG', data: '14/12', feriado: false });
  assert.equal(folhaDaSemana('Mercadinho', s1, 1).colunas[4].feriado, true);
});
test('a folha sai do mesmo modelo da tela', () => {
  const f = folhaDaSemana('Mercadinho', s0, 0);
  assert.deepEqual(f.linhas[2].celulas[0], ['07:00–16:00', 'almoço 12:00–13:00']);
  assert.deepEqual(f.linhas[0].celulas[0], ['Folga']);
  assert.equal(f.rodape.aviso, 'guia; confirme com o contador e o sindicato');
  assert.equal(f.rodape.vigencia, 'Vigência: 14/12/2026 a 20/12/2026');
});
test('dia fechado vira traço; turno sem almoço tem uma linha só', () => {
  const l = lojaTodosOsDias('07:00', '21:00'); l.dias[2].aberto = false;
  const m = montarSemana(entradas(l, [pessoa('p1')]), [turno('p1', 0, '07:00', '11:00')], 0);
  const f = folhaDaSemana('L', m, 0);
  assert.equal(f.abre[2], '—'); assert.equal(f.fecha[2], '—'); assert.deepEqual(f.linhas[0].celulas[0], ['07:00–11:00']);
});

test('"Abre" e "Fecha" quebram entre um nome e outro, em até duas linhas', async () => {
  const { emDuasLinhas } = await import('../site/js/saidas/imagem-escala.js');
  const ctx = { familia: 'x', measureText: (t) => ({ width: t.length * 10 }) };   // 10 px por letra
  assert.deepEqual(emDuasLinhas(ctx, 'Ana, Bia', 100), ['Ana, Bia']);
  assert.deepEqual(emDuasLinhas(ctx, 'Maria, Joana, Carlos', 120), ['Maria,', 'Joana, Carlos']);
  assert.deepEqual(emDuasLinhas(ctx, 'Maria Aparecida Silva, Joana', 120), ['Maria Aparecida Silva,', 'Joana']);
  assert.deepEqual(emDuasLinhas(ctx, '—', 100), ['—']);
});
test('abrirParaImprimir devolve false, sem rejeitar, quando o desenho falha', async () => {
  const { abrirParaImprimir } = await import('../site/js/saidas/imagem-escala.js');
  globalThis.document = { createElement: () => ({ toBlob: (pronto) => pronto(null) }) };
  try {
    assert.equal(await abrirParaImprimir({}, () => { throw new Error('desenho falhou'); }), false);
  } finally { delete globalThis.document; }
});
