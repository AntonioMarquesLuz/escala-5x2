import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { canvasFalso } from './apoio/canvas-falso.js';
import { montar } from '../site/js/tela/passo-escala.js';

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

function tela() {
  const hoje = new Date('2026-12-10T12:00');
  const ctx = {
    dados: dadosComEscala(), config: COM_NOTURNO, hoje: () => hoje, aparelho: { ios: true, atalho: true },
    tela: { semana: 0, dia: 0 }, ir() {}, redesenhar() {}, avisar: (texto, nivel) => avisos.push({ texto, nivel }),
  };
  document.body.append(...montar(ctx));
  return (id) => document.getElementById(id);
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
