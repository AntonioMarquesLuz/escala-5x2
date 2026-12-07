import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { canvasFalso } from './apoio/canvas-falso.js';
import { montar } from '../site/js/tela/passo-escala.js';
import { envioDaEscala } from '../site/js/saidas/envio-imagens.js';

// O passo Escala no atalho do iPhone: Imprimir e a folha do contador compartilham imagens.
// O compartilhar falso recusa um segundo pedido com o primeiro ainda aberto, como o iPhone.
let desinstalar, partilhas, avisos, falharDesenho;
const navegadorDoNode = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
beforeEach(() => {
  desinstalar = instalarDom();
  partilhas = []; avisos = []; falharDesenho = false;
  const criar = document.createElement;
  Object.assign(document, {
    documentElement: {}, fonts: { load: async () => {} },
    createElement: (tag) => {
      if (tag !== 'canvas') return criar(tag);
      if (falharDesenho) throw new Error('sem memória de canvas');
      return { ...canvasFalso().canvas, width: 300, height: 150, toBlob: (pronto) => pronto(new Blob(['png'], { type: 'image/png' })) };
    },
  });
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  let aberto = false;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true, writable: true,
    value: {
      canShare: () => true,
      share: async (dados) => {
        partilhas.push(dados);
        if (aberto) throw Object.assign(new Error('já tem um compartilhar aberto'), { name: 'InvalidStateError' });
        aberto = true;
        await new Promise((r) => setTimeout(r, 20));
        aberto = false;
      },
    },
  });
});
afterEach(() => {
  desinstalar(); delete globalThis.getComputedStyle;
  Object.defineProperty(globalThis, 'navigator', navegadorDoNode);
});

function tela(mudar = () => {}) {
  const hoje = new Date('2026-12-10T12:00');
  const ctx = {
    dados: dadosComEscala(), config: COM_NOTURNO, hoje: () => hoje, aparelho: { ios: true, atalho: true },
    tela: { semana: 0, dia: 0 }, ir() {}, redesenhar() {}, avisar: (texto, nivel) => avisos.push({ texto, nivel }),
  };
  mudar(ctx.dados);
  document.body.append(...montar(ctx));
  const $ = (id) => document.getElementById(id);
  $.ctx = ctx;
  return $;
}
const tocar = (botao) => botao.dispatch('click');
// Espera o botão sair do "Preparando…": o envio terminou.
async function esperarFim(botao) {
  for (let i = 0; i < 200 && botao.hasAttribute('aria-busy'); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(botao.hasAttribute('aria-busy'), false, 'o envio terminou');
}

test('dois toques seguidos em Imprimir: um só compartilhar e nenhum aviso', async () => {
  const $ = tela();
  const imprimir = $('imprimir');
  tocar(imprimir); tocar(imprimir);
  assert.equal(imprimir.textContent, 'Preparando…');
  assert.equal(imprimir.getAttribute('aria-busy'), 'true');
  await esperarFim(imprimir);
  assert.equal(partilhas.length, 1);
  assert.deepEqual(avisos, []);
  assert.equal($('abrir-para-imprimir').hidden, true);
  assert.equal(imprimir.textContent, 'Imprimir');
});

test('Imprimir e logo a folha do contador: o segundo toque é ignorado', async () => {
  const $ = tela();
  const imprimir = $('imprimir'), contador = $('folha-contador');
  tocar(imprimir); tocar(contador);
  assert.equal(contador.textContent, 'Folha para o contador', 'o botão ignorado não muda');
  assert.equal(contador.hasAttribute('aria-busy'), false);
  await esperarFim(imprimir);
  assert.equal(partilhas.length, 1);
  assert.equal(partilhas[0].title, 'Escala');
  assert.deepEqual(avisos, []);
  // terminado o envio, o contador responde de novo
  tocar(contador);
  assert.equal(contador.textContent, 'Preparando…');
  await esperarFim(contador);
  assert.equal(partilhas.length, 2);
  assert.equal(partilhas[1].title, 'Folha para o contador');
  assert.equal(contador.textContent, 'Folha para o contador');
});

// Tempo-limite do envio: o relógio falso só entra depois das imagens prontas (o desenho usa setTimeout de verdade).
const soltar = () => new Promise((r) => setImmediate(r));
async function comRelogioFalso($, corpo) {
  await envioDaEscala($.ctx.dados, false, $.ctx.config).pronto;
  mock.timers.enable({ apis: ['setTimeout'] });
  try { await corpo(); } finally { mock.timers.reset(); }
}

test('compartilhar que nunca responde: em 15 s o botão volta e um toque novo compartilha de novo', async () => {
  const $ = tela();
  const imprimir = $('imprimir');
  await comRelogioFalso($, async () => {
    navigator.share = async (dados) => { partilhas.push(dados); await new Promise(() => {}); };
    tocar(imprimir); await soltar();
    assert.equal(partilhas.length, 1);
    mock.timers.tick(14999);
    assert.equal(imprimir.getAttribute('aria-busy'), 'true', 'antes dos 15 s ainda espera');
    mock.timers.tick(1);
    assert.equal(imprimir.textContent, 'Imprimir');
    assert.equal(imprimir.hasAttribute('aria-busy'), false);
    assert.deepEqual(avisos, [], 'nenhum aviso novo');
    tocar(imprimir); await soltar();
    assert.equal(partilhas.length, 2, 'o toque novo chama o compartilhar');
    assert.equal(imprimir.getAttribute('aria-busy'), 'true');
    mock.timers.tick(15000); // solta a trava do segundo envio: ela é do módulo e passaria para o próximo teste
  });
});

test('envio velho que termina depois do tempo-limite não mexe no envio novo', async () => {
  const $ = tela();
  const imprimir = $('imprimir');
  await comRelogioFalso($, async () => {
    const abertos = [];
    navigator.share = (dados) => { partilhas.push(dados); return new Promise((ok, erro) => abertos.push({ ok, erro })); };
    tocar(imprimir); await soltar();
    mock.timers.tick(15000);
    tocar(imprimir); await soltar();
    assert.equal(partilhas.length, 2);
    abertos[0].erro(Object.assign(new Error('recusado'), { name: 'InvalidStateError' })); // o velho termina como "recusada"
    await soltar();
    assert.equal(imprimir.textContent, 'Preparando…', 'o botão do envio novo não muda');
    assert.equal(imprimir.getAttribute('aria-busy'), 'true');
    assert.deepEqual(avisos, [], 'sem aviso do envio velho');
    assert.equal($('abrir-para-imprimir').hidden, true);
    tocar(imprimir); await soltar();
    assert.equal(partilhas.length, 2, 'a trava do envio novo continua');
    abertos[1].ok(); await soltar();
    assert.equal(imprimir.textContent, 'Imprimir');
    assert.equal(imprimir.hasAttribute('aria-busy'), false);
  });
});

test('envio velho que termina depois do tempo-limite, sem envio novo, aplica o resultado', async () => {
  const $ = tela();
  const imprimir = $('imprimir');
  await comRelogioFalso($, async () => {
    let recusa;
    navigator.share = (dados) => { partilhas.push(dados); return new Promise((ok, erro) => { recusa = erro; }); };
    tocar(imprimir); await soltar();
    mock.timers.tick(15000);
    recusa(Object.assign(new Error('recusado'), { name: 'InvalidStateError' }));
    await soltar();
    assert.equal(avisos.length, 1);
    assert.equal($('abrir-para-imprimir').hidden, false);
    assert.equal(imprimir.textContent, 'Imprimir');
  });
});

test('o desenho que falhou não fica guardado: o toque seguinte prepara de novo e compartilha', async (t) => {
  t.mock.method(console, 'error', () => {});
  falharDesenho = true;
  const $ = tela();
  const imprimir = $('imprimir');
  tocar(imprimir);
  await esperarFim(imprimir);
  assert.equal(partilhas.length, 0);
  assert.equal(avisos.length, 1, 'a falha é avisada');
  falharDesenho = false;
  tocar(imprimir);
  await esperarFim(imprimir);
  assert.equal(partilhas.length, 1);
  assert.equal(partilhas[0].files.length, 4);
  assert.equal($('abrir-para-imprimir').hidden, true);
});

test('depois de uma falha ao desenhar, "Abrir para imprimir" pede o envio de novo e mostra as imagens', async (t) => {
  t.mock.method(console, 'error', () => {});
  falharDesenho = true;
  const quadro = document.createElement('div'); quadro.id = 'tela'; document.body.append(quadro); // onde as imagens entram
  const $ = tela();
  const imprimir = $('imprimir');
  tocar(imprimir);
  await esperarFim(imprimir);
  assert.equal($('abrir-para-imprimir').hidden, false, 'o botão aparece');
  assert.equal(avisos.length, 1, 'a falha é avisada');
  falharDesenho = false;
  tocar($('abrir-para-imprimir'));
  for (let i = 0; i < 200 && !$('imagens-prontas'); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal($('imagens-prontas')?.children.length, 4, 'as imagens aparecem');
  assert.equal(avisos.length, 1, 'sem novo aviso de erro');
});

test('com erro na conferência, só o rascunho sai, e em imagens marcadas', async () => {
  const $ = tela((d) => { const t = d.escala.turnos.find((x) => x.intervalo); t.fim = t.inicio + 630; });
  assert.equal($('imprimir').hasAttribute('disabled'), true);
  assert.equal($('folha-contador').hasAttribute('disabled'), true);
  assert.equal($('rascunho').hasAttribute('disabled'), false);
  tocar($('rascunho'));
  await esperarFim($('rascunho'));
  assert.equal(partilhas.length, 1);
  assert.equal(partilhas[0].title, 'Rascunho para o contador');
  assert.equal(partilhas[0].files[0].name, 'rascunho-folha-contador.png');
  assert.ok(partilhas[0].files.some((f) => f.name === 'rascunho-conferencia-1.png'));
  assert.ok($('rascunho-ajuda').textContent.includes('Salvar cópia'));
  assert.ok($('saida-bloqueada').textContent.includes('Rascunho para o contador'));
});

test('a dica diz que o dia é para ver e o nome troca a jornada', () => {
  const $ = tela();
  assert.equal($('ajuste-dica').textContent, 'Toque ou clique no dia de uma pessoa para ver a entrada, o almoço e a saída. No nome, troca a jornada. Os horários se mudam em Jornadas.');
  assert.ok([...document.body.todos()].some((n) => /^toque-/.test(n.id) && n.tagName === 'BUTTON'), 'no celular a linha do cartão é botão');
});

test('no cartão do celular o nome e o dia são botões irmãos: cada toque abre só a sua janela', () => {
  const $ = tela();
  const botoes = [...document.body.todos()].filter((n) => n.tagName === 'BUTTON');
  assert.ok(botoes.every((b) => !b.parent || !b.parent.closest('button')), 'nenhum botão dentro de botão');
  assert.equal($('nome-cartao-p1').parent.closest('button'), null);
  assert.equal($('toque-p1-0').parent, $('nome-cartao-p1').parent.parent);
  tocar($('toque-p1-0'));
  assert.ok($('dia')); assert.equal($('pessoa'), null);
  tocar($('dia-fechar'));
  $.ctx.mudar = (fn) => { const c = structuredClone($.ctx.dados); fn(c); $.ctx.dados = c; return true; };
  tocar($('nome-cartao-p1'));
  assert.ok($('pessoa')); assert.equal($('dia'), null);
});

test('no computador o dia mostra só as horas e abre o detalhe só para ver; o foco volta à célula', () => {
  const $ = tela();
  const t = $.ctx.dados.escala.turnos.find((x) => x.intervalo && x.dia < 7);
  const celula = $(`celula-${t.pessoaId}-${t.dia}`);
  assert.match(celula.textContent, /^\d+h(\d\d)?$/);
  tocar(celula);
  const janela = document.body.querySelector('dialog#dia');
  assert.ok(janela);
  const texto = janela.textContent, h = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  assert.ok($('dia-titulo').textContent.startsWith(`${$.ctx.dados.equipe.find((p) => p.id === t.pessoaId).nome} · `));
  for (const x of [`Entrada ${h(t.inicio)}`, `Almoço ${h(t.intervalo.inicio)}–${h(t.intervalo.fim)}`, `Saída ${h(t.fim)}`]) assert.ok(texto.includes(x), x);
  assert.equal(janela.querySelectorAll('input').length + janela.querySelectorAll('select').length, 0);
  tocar($('dia-fechar'));
  assert.equal($('dia'), null);
  assert.equal(document.activeElement, celula);
});

test('o dia de quem está sem nome abre com "Pessoa sem nome" no título', () => {
  const $ = tela((d) => { d.equipe[0].nome = ''; });
  tocar($('toque-p1-0'));
  assert.ok($('dia-titulo').textContent.startsWith('Pessoa sem nome · '));
});

test('o dia de folga abre o detalhe com "Folga"', () => {
  const $ = tela();
  const folga = [...document.body.todos()].find((n) => /^celula-/.test(n.id) && n.textContent === 'Folga');
  tocar(folga);
  assert.ok($('dia').textContent.includes('Folga'));
  assert.ok(!$('dia').textContent.includes('Entrada'));
});

test('o nome abre a janela da pessoa; trocar a jornada grava, a escala fica desatualizada e o foco volta ao nome', () => {
  const $ = tela((d) => d.jornadas.push({ id: 'j2', nome: 'Meio período', tipo: '5x2', semanalH: 20 }));
  const ctx = $.ctx;
  ctx.mudar = (fn) => { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; };
  ctx.redesenhar = () => document.body.replaceChildren(...montar(ctx));
  const nome = ctx.dados.equipe[0].nome;
  for (const b of [$('nome-p1'), $('nome-cartao-p1')]) {
    assert.equal(b.tagName, 'BUTTON');
    assert.equal(b.getAttribute('aria-label'), `Editar ${nome}`);
  }
  tocar($('nome-p1'));
  assert.ok(document.body.querySelector('dialog#pessoa'));
  assert.equal($('pessoa-titulo').textContent, nome);
  $('jornada-p1').value = 'j2'; $('jornada-p1').dispatch('change');
  assert.equal(ctx.dados.equipe[0].jornadas[0].jornadaId, 'j2');
  assert.equal(ctx.dados.equipeAlteradaEm, ctx.hoje().toISOString());
  assert.ok(!document.body.textContent.includes(COM_NOTURNO.textos.desatualizada), 'a Escala só é refeita ao fechar');
  tocar($('pessoa-fechar'));
  assert.equal($('pessoa'), null);
  assert.ok(document.body.textContent.includes(COM_NOTURNO.textos.desatualizada));
  assert.equal(document.activeElement, $('nome-p1'));
  // Esc: o próprio <dialog> fecha, com o mesmo evento "close"
  tocar($('nome-cartao-p1'));
  document.activeElement = null;
  $('pessoa').close();
  assert.equal($('pessoa'), null);
  assert.equal(document.activeElement, $('nome-p1'));
});

test('sem erro, o rascunho também sai', () => {
  const $ = tela();
  assert.equal($('rascunho').hasAttribute('disabled'), false);
});

test('no atalho, com a escala sem erro, as imagens do rascunho já são preparadas antes do toque', async () => {
  const nomes = [], FileOriginal = globalThis.File;
  globalThis.File = class extends FileOriginal { constructor(partes, nome, opcoes) { super(partes, nome, opcoes); nomes.push(nome); } };
  try {
    const $ = tela();
    assert.equal($('imprimir').hasAttribute('disabled'), false, 'a escala está sem erro');
    for (let i = 0; i < 200 && !nomes.includes('rascunho-folha-contador.png'); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(nomes.includes('rascunho-folha-contador.png'), 'o rascunho foi desenhado sem ninguém tocar');
    assert.equal(partilhas.length, 0, 'nada foi compartilhado ainda');
  } finally { globalThis.File = FileOriginal; }
});
