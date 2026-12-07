import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala, jornada12x36 } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { horarioPadrao, jornadaPadrao } from '../site/js/dados/jornadas.js';
import { abrirPessoa } from '../site/js/tela/pessoa-na-escala.js';
import { montar as montarEquipe } from '../site/js/tela/passo-equipe.js';
import { montarVista } from '../site/js/tela/vista-escala.js';

// A janela da pessoa na Escala: jornada, rodízio, folga preferida e trocas, gravados na hora.
const ctxDe = (hoje = '2026-12-10T12:00') => {
  const dados = dadosComEscala();
  dados.jornadas.push({ id: 'j2', nome: 'Meio período', tipo: '5x2', semanalH: 20 });
  const ctx = {
    dados, config: COM_NOTURNO, hoje: () => new Date(hoje), ir() {}, redesenhar() {}, aparelho: { ios: true, atalho: true },
    mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; },
  };
  return ctx;
};
const id = (x) => document.getElementById(x);
// fecha a janela aberta (se houver) e abre de novo, como quem toca no nome outra vez
const remontar = (ctx) => { id('pessoa')?.close(); abrirPessoa(ctx, 'p1'); };
const comTela = (ctx, fn) => {
  const desinstalar = instalarDom();
  try { remontar(ctx); fn(); } finally { desinstalar(); }
};
const incluir = (data, jornada) => {
  id('troca-data-p1').value = data;
  id('troca-jornada-p1').value = jornada;
  id('incluir-troca-p1').dispatch('click');
};

test('a janela tem o nome no título e só os campos da jornada; Fechar a tira', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    assert.equal(id('pessoa').tagName, 'DIALOG');
    assert.equal(id('pessoa-titulo').textContent, ctx.dados.equipe[0].nome);
    for (const x of ['jornada-p1', 'folga-p1', 'incluir-troca-p1']) assert.ok(id(x), x);
    for (const x of ['nome-p1', 'funcao-p1', 'fora-p1', 'remover-p1']) assert.equal(id(x), null, x);
    id('pessoa-fechar').dispatch('click');
    assert.equal(id('pessoa'), null);
  });
});

test('o seletor Jornada lista as jornadas e grava no primeiro período', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    const s = id('jornada-p1');
    assert.deepEqual(s.querySelectorAll('option').map((o) => o.textContent), ['Jornada padrão', 'Meio período']);
    s.value = 'j2'; s.dispatch('change');
    assert.equal(ctx.dados.equipe[0].jornadas[0].jornadaId, 'j2');
    assert.equal(ctx.dados.equipeAlteradaEm, ctx.hoje().toISOString());
  });
});

test('troca numa segunda entra no histórico', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    incluir('2026-12-28', 'j2');
    assert.deepEqual(ctx.dados.equipe[0].jornadas, [{ desde: null, jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j2', rodizio: 0 }]);
    const t = id('historico-p1').textContent;
    for (const x of ['início', '27/12/2026', '28/12/2026', 'Meio período']) assert.ok(t.includes(x), x);
  });
});

test('troca fora da segunda é recusada com o erro', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    incluir('2026-12-29', 'j2');
    assert.equal(ctx.dados.equipe[0].jornadas.length, 1);
    assert.ok(id('troca-p1-erro').textContent.includes('escolha uma segunda-feira: a troca vale a partir dela'));
  });
});

test('remover troca; o primeiro período não tem botão', () => {
  const ctx = ctxDe();
  comTela(ctx, () => {
    incluir('2026-12-28', 'j2');
    assert.equal(id('remover-troca-p1-0'), null);
    id('remover-troca-p1-1').dispatch('click');
    assert.equal(ctx.dados.equipe[0].jornadas.length, 1);
    assert.equal(id('historico-p1'), null);
    assert.equal(document.activeElement, id('jornada-p1'));
  });
});

test('com uma só jornada o formulário de troca não aparece; com histórico, a tabela continua', () => {
  const ctx = ctxDe();
  ctx.dados.jornadas.pop();
  comTela(ctx, () => { assert.equal(id('incluir-troca-p1'), null); assert.ok(id('jornada-p1')); });
  ctx.dados.jornadas.push({ id: 'j2', nome: 'Meio período', tipo: '5x2', semanalH: 20 });
  comTela(ctx, () => { assert.ok(id('incluir-troca-p1')); });
  ctx.dados.equipe[0].jornadas.push({ desde: '2026-12-28', jornadaId: 'j1', rodizio: 0 });
  ctx.dados.jornadas.pop();
  comTela(ctx, () => { assert.equal(id('incluir-troca-p1'), null); assert.ok(id('historico-p1')); });
});

// p2 já está no rodízio A da jornada de ciclo j2
const ctxCiclo = () => {
  const ctx = ctxDe();
  ctx.dados.jornadas[1] = { ...jornadaPadrao(), id: 'j2', nome: 'Ciclo', ciclo: [[5, 6], [2, 6], [0, 6]], horario: horarioPadrao() };
  ctx.dados.loja.inicioDoCiclo = '2026-12-14';
  ctx.dados.equipe[1].jornadas[0].jornadaId = 'j2';
  return ctx;
};
const escolher = (campo, valor) => { id(campo).value = valor; id(campo).dispatch('change'); };

test('escolher jornada de ciclo sugere o rodízio com menos gente', () => {
  const ctx = ctxCiclo();
  comTela(ctx, () => {
    assert.equal(id('rodizio-p1'), null);
    escolher('jornada-p1', 'j2');
    assert.deepEqual(ctx.dados.equipe[0].jornadas[0], { desde: null, jornadaId: 'j2', rodizio: 1 });
    remontar(ctx);
    assert.equal(id('rodizio-p1').querySelectorAll('option').length, 3);
    assert.equal(id('rodizio-p1').value, '1');
    // a Equipe mostra a jornada e o rodízio sob o nome
    document.body.append(...montarEquipe(ctx));
    assert.ok(id('cabecalho-p1').textContent.includes('Ciclo · rodízio B'));
  });
});

test('mudar o rodízio grava no primeiro período', () => {
  const ctx = ctxCiclo();
  comTela(ctx, () => {
    escolher('jornada-p1', 'j2');
    escolher('rodizio-p1', '2');
    assert.equal(ctx.dados.equipe[0].jornadas[0].rodizio, 2);
    assert.ok(id('rodizio-p1').querySelectorAll('option')[2].textContent.startsWith('C · 1 pessoa'));
    escolher('jornada-p1', 'j1');
    assert.equal(ctx.dados.equipe[0].jornadas[0].rodizio, 0);
    assert.equal(id('rodizio-p1'), null);
  });
});

test('mudar o rodízio redesenha o histórico', () => {
  const ctx = ctxCiclo();
  ctx.dados.equipe[0].jornadas = [{ desde: null, jornadaId: 'j2', rodizio: 0 }, { desde: '2026-12-28', jornadaId: 'j2', rodizio: 0 }];
  comTela(ctx, () => {
    assert.ok(id('historico-p1').textContent.includes('Ciclo (rodízio A)'));
    escolher('rodizio-p1', '2');
    assert.ok(id('historico-p1').textContent.includes('Ciclo (rodízio C)'));
  });
});

test('sem escala, os rótulos do rodízio usam a segunda que a Escala sugere', () => {
  const ctx = ctxCiclo();
  ctx.dados.opcoes.primeiraSemana = '';
  comTela(ctx, () => {
    escolher('jornada-p1', 'j2');
    remontar(ctx);
    assert.ok(id('rodizio-p1').querySelectorAll('option')[0].textContent.includes('folgas na semana de 14/12: Sáb e Dom'));
  });
});

test('folga preferida some quando todos os períodos são de ciclo', () => {
  const ctx = ctxCiclo();
  comTela(ctx, () => {
    assert.ok(id('folga-p1'));
    escolher('jornada-p1', 'j2');
    assert.equal(id('folga-p1'), null);
  });
  const desinstalar = instalarDom();
  try { abrirPessoa(ctx, 'p2'); assert.equal(id('folga-p2'), null); } finally { desinstalar(); }
});

test('troca para jornada de ciclo leva o rodízio', () => {
  const ctx = ctxCiclo();
  comTela(ctx, () => {
    id('troca-data-p1').value = '2026-12-28';
    escolher('troca-jornada-p1', 'j2');
    assert.equal(id('troca-rodizio-p1').hidden, false);
    assert.equal(id('troca-rodizio-p1').querySelectorAll('option').length, 3);
    assert.equal(id('troca-rodizio-p1').value, '1');
    id('troca-rodizio-p1').value = '2';
    id('incluir-troca-p1').dispatch('click');
    assert.deepEqual(ctx.dados.equipe[0].jornadas[1], { desde: '2026-12-28', jornadaId: 'j2', rodizio: 2 });
    assert.ok(id('historico-p1').textContent.includes('Ciclo (rodízio C)'));
    escolher('troca-jornada-p1', 'j1');
    assert.equal(id('troca-rodizio-p1').hidden, true);
  });
});

test('12x36: rodízio A ou B com os plantões da semana', () => {
  const ctx = ctxDe();
  ctx.dados.jornadas[1] = jornada12x36('j2');
  ctx.dados.loja.inicioDoCiclo = '2026-12-14';
  ctx.dados.equipe[1].jornadas[0].jornadaId = 'j2';
  comTela(ctx, () => {
    escolher('jornada-p1', 'j2');
    assert.equal(ctx.dados.equipe[0].jornadas[0].rodizio, 1);
    remontar(ctx);
    assert.equal(id('rodizio-p1').querySelectorAll('option').length, 2);
    assert.equal(id('rodizio-p1').value, '1');
    assert.match(id('rodizio-p1').querySelectorAll('option')[0].textContent, /^A · 1 pessoa · plantões na semana de \d\d\/12: Seg/);
    assert.equal(id('folga-p1'), null);
  });
});

test('Simular: sem aoTocarNoNome nem aoTocarNoDia, nem o nome nem o dia viram botão', () => {
  const d = dadosComEscala();
  const desinstalar = instalarDom();
  try {
    const ctx = { config: COM_NOTURNO, tela: { semana: 0, dia: 0 }, redesenhar() {} };
    document.body.append(...montarVista(ctx, { loja: d.loja, equipe: d.equipe, opcoes: d.opcoes, jornadas: d.jornadas }, d.escala.turnos));
    assert.deepEqual([...document.body.todos()].filter((n) => /^(nome|celula|toque)-/.test(n.id)), []);
    assert.ok(document.body.textContent.includes(d.equipe[0].nome));
  } finally { desinstalar(); }
});
