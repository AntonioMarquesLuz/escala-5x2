import { CONFIG } from '../site/js/config.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALTURA, LARGURA, MARGEM, FONTE_MIN_PX, alturaDaFolha, alturaDaPessoa, alturasDasLinhas, folhaDaSemana, larguraAproximada, linhasDaLista, linhasDoTexto, nomeNaLista, partirEmPartes } from '../site/js/saidas/folha.js';
import { folhaDoContador } from '../site/js/saidas/folha-contador.js';
import { amostra } from './apoio/folha-amostra.js';
import { conferirRodape, desenharNoFalso } from './apoio/canvas-falso.js';
import { montarSemana } from '../site/js/motor/apresentacao.js';
import { COM_NOTURNO, dadosComEscala, lojaTodosOsDias, pessoa, entradas, turno, escalaFeitaAMao } from './apoio/fixtures.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';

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
test('7 pessoas com hora noturna: a linha baixa só o que precisa, acima do mínimo, e a folha cabe', async () => {
  const { desenharFolha } = await import('../site/js/saidas/imagem-escala.js');
  const folha = amostra(7, { noturno: true });
  assert.equal(partirEmPartes(folha).length, 1);
  const principais = alturasDasLinhas(folha).map((m) => m.principal);
  assert.ok(principais.every((h) => h > alturaDaPessoa(15)), `linhas de ${principais}`); // 68, a mínima
  assert.ok(alturaDaFolha(folha) <= ALTURA - 2 * MARGEM);
  // a maior que cabe: um pixel a mais em cada linha já passaria da página
  assert.ok(alturaDaFolha(folha) + folha.linhas.length > ALTURA - 2 * MARGEM);
  conferirRodape(desenharNoFalso(desenharFolha, folha));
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

test('Abre e Fecha: só o primeiro nome, com o nome inteiro quando outra pessoa tem o mesmo primeiro nome', () => {
  assert.equal(nomeNaLista('Maria Aparecida', ['Maria Aparecida', 'Bruno Lima']), 'Maria');
  assert.equal(nomeNaLista('  Bruno  Lima ', ['Maria Aparecida', '  Bruno  Lima ']), 'Bruno');
  const ana = ['Ana Paula', 'Ana Lima', 'Bruno Souza'];
  assert.deepEqual(ana.map((n) => nomeNaLista(n, ana)), ['Ana Paula', 'Ana Lima', 'Bruno']);
  const acento = ['Ana', 'ána souza'];
  assert.deepEqual(acento.map((n) => nomeNaLista(n, acento)), ['Ana', 'ána souza']);
});
test('a folha mostra o primeiro nome em Abre e Fecha, e o nome inteiro na coluna Pessoa', () => {
  const nomes = ['Ana Paula', 'Ana Lima', 'Bruno Souza'];
  const e = entradas(lojaTodosOsDias('08:00', '12:00', 3), nomes.map((n, i) => pessoa('p' + i, { nome: n })));
  const f = folhaDaSemana('L', montarSemana(e, gerarEscala(e), 0), 0);
  assert.deepEqual(f.linhas.map((l) => l.nome), nomes);
  assert.ok(f.abre.every((a) => a === '—' || a.split(', ').every((n) => ['Ana Paula', 'Ana Lima', 'Bruno'].includes(n))), f.abre.join(' | '));
  assert.ok(f.abre.some((a) => a.includes('Bruno')));
});
// Um bar de verdade: o gerador monta a escala, 7 pessoas com nome e sobrenome, hora noturna ligada, todos os dias.
test('bar com hora noturna e 7 pessoas: cada semana sai numa imagem só e cabe', async () => {
  const { desenharFolha } = await import('../site/js/saidas/imagem-escala.js');
  const nomes = ['Ana Paula Souza', 'Bruno Henrique Lima', 'Camila Ferreira', 'Diego Martins Costa', 'Elisa Barbosa', 'Fábio Rodrigues Alves', 'Gabriela Nogueira'];
  for (const porDia of [3, 4]) {
    const e = entradas(lojaTodosOsDias('14:00', '23:30', porDia), nomes.map((n, i) => pessoa('p' + i, { nome: n, funcao: 'Atendente' })));
    const turnos = gerarEscala(e, COM_NOTURNO);
    for (let s = 0; s < 4; s++) {
      const folha = folhaDaSemana('Bar do Zé', montarSemana(e, turnos, s, COM_NOTURNO), s, COM_NOTURNO);
      assert.ok(folha.abre.some((a) => a.includes(',')), 'mais de uma pessoa abre no mesmo dia');
      const partes = partirEmPartes(folha);
      assert.equal(partes.length, 1, `${porDia} por dia, semana ${s + 1}: ${partes.length} partes`);
      assert.ok(alturaDaFolha(partes[0]) <= ALTURA - 2 * MARGEM);
      conferirRodape(desenharNoFalso(desenharFolha, partes[0]));
    }
  }
});
test('"Abre" e "Fecha" quebram entre um nome e outro; o nome que não cabe sozinho quebra entre as palavras dele', () => {
  const m = (t) => t.length * 10; // 10 px por letra
  assert.deepEqual(linhasDaLista('Ana, Bia', 100, 23, m), ['Ana, Bia']);
  assert.deepEqual(linhasDaLista('Maria, Joana, Carlos', 130, 23, m), ['Maria, Joana,', 'Carlos']);
  assert.deepEqual(linhasDaLista('Maria Aparecida Silva, Joana', 220, 23, m), ['Maria Aparecida Silva,', 'Joana']);
  assert.deepEqual(linhasDaLista('Maria Aparecida Silva, Joana', 120, 23, m), ['Maria', 'Aparecida', 'Silva,', 'Joana']);
  assert.deepEqual(linhasDaLista('—', 100, 23, m), ['—']);
});

// Caixa ocupada pelo texto: x pelo alinhamento; y pela linha de base (a letra sobe 0,8 e desce 0,2 do tamanho).
function caixa({ x, y, px, alinhar, base, largura }) {
  const x0 = alinhar === 'center' ? x - largura / 2 : alinhar === 'right' ? x - largura : x;
  const y0 = base === 'middle' ? y - px / 2 : y - 0.8 * px;
  return { x0, x1: x0 + largura, y0, y1: y0 + px };
}
function conferirDesenho(desenhar, folha) {
  const r = desenharNoFalso(desenhar, folha);
  assert.equal(r.imagens, 0, 'sem logo');
  assert.ok(r.textos.length > 0);
  for (const t of r.textos) {
    const c = caixa(t), quem = `"${t.t}" (${t.px} px)`;
    assert.ok(!t.t.includes('…'), quem);
    assert.ok(t.px >= FONTE_MIN_PX, quem);
    assert.ok(c.x0 >= MARGEM - 0.5 && c.x1 <= LARGURA - MARGEM + 0.5, `${quem} passa da margem dos lados`);
    assert.ok(c.y0 >= MARGEM - 0.5 && c.y1 <= ALTURA - MARGEM + 0.5, `${quem} passa da margem de cima ou de baixo`);
    for (const [xa, ya, xb, yb] of r.tracos) {
      const vertical = xa === xb && xa > c.x0 + 0.5 && xa < c.x1 - 0.5 && Math.max(ya, yb) > c.y0 && Math.min(ya, yb) < c.y1;
      const horizontal = ya === yb && ya > c.y0 + 0.5 && ya < c.y1 - 0.5 && Math.max(xa, xb) > c.x0 && Math.min(xa, xb) < c.x1;
      assert.ok(!vertical && !horizontal, `${quem} passa da borda da célula`);
    }
  }
  return r;
}
test('a imagem não corta nem passa da célula', async () => {
  const { desenharFolha } = await import('../site/js/saidas/imagem-escala.js');
  // uma palavra de 15 letras não cabe na coluna do nome a 26 px: a letra dela encolhe
  const palavraLonga = { ...amostra(3), loja: 'Loja', abre: Array(7).fill('Bartolomeuzinho, Ana') };
  palavraLonga.linhas[0].nome = 'Bartolomeuzinho Souza';
  for (const folha of [amostra(25, { noturno: true, nomesLongos: true, lojaLonga: true }), amostra(6), palavraLonga]) {
    const partes = partirEmPartes(folha);
    for (const p of partes) {
      const r = conferirDesenho(desenharFolha, p), { textos } = r;
      conferirRodape(r);
      for (const l of p.linhas) assert.ok(textos.some((t) => l.nome.startsWith(t.t) || l.nome.includes(t.t)), l.nome);
      if (p.parte) assert.ok(textos.some((t) => t.t === `parte ${p.parte.n} de ${p.parte.de}`));
    }
  }
});
test('com a mesma medida na divisão e no desenho, a tabela não entra no rodapé', async () => {
  const { desenharFolha } = await import('../site/js/saidas/imagem-escala.js');
  // 15% mais larga que a aproximada: mais linhas e mais altura. Só a altura é conferida aqui; a essa largura,
  // o almoço a 23 px (a letra mínima) já não cabe na coluna do dia.
  const pessimista = (t, px, peso) => 1.15 * larguraAproximada(t, px, peso);
  for (const folha of [amostra(25, { noturno: true, nomesLongos: true, lojaLonga: true }), amostra(30, { noturno: true }), amostra(30), amostra(6)])
    for (const p of partirEmPartes(folha, pessimista)) conferirRodape(desenharNoFalso(desenharFolha, p, pessimista));
});
test('a folha do contador: mesmo topo, sem logo, nada cortado', async () => {
  const { desenharFolhaDoContador } = await import('../site/js/saidas/imagem-escala.js');
  const { textos } = conferirDesenho(desenharFolhaDoContador, folhaDoContador(dadosComEscala(), COM_NOTURNO));
  assert.ok(textos.some((t) => t.t === 'Folha para o contador' && Math.abs(caixa(t).x0 + t.largura / 2 - LARGURA / 2) < 1));
  assert.ok(!textos.some((t) => /taina estenio$/i.test(t.t)));
});
test('a folha do contador com a regra do 12x36 e a hora noturna continua cabendo', async () => {
  const { desenharFolhaDoContador } = await import('../site/js/saidas/imagem-escala.js');
  const d = dadosComEscala();
  d.jornadas.push({ id: 'j2', nome: 'Plantão', tipo: '12x36', entrada: 420, indenizado: false });
  d.loja.inicioDoCiclo = '2026-12-14';
  d.equipe[1].jornadas[0].jornadaId = 'j2';
  for (const config of [CONFIG, COM_NOTURNO]) {
    const r = conferirDesenho(desenharFolhaDoContador, folhaDoContador(d, config));
    assert.ok(r.textos.some((t) => t.t.startsWith('12x36: plantão')));
    conferirRodape(r);
  }
});
