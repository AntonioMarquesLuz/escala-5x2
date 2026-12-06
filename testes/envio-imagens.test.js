import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { dadosComEscala, pessoa } from './apoio/fixtures.js';
import { canvasFalso, conferirRodape, desenharNoFalso } from './apoio/canvas-falso.js';
import { larguraAproximada } from '../site/js/saidas/folha.js';
import { envioDaEscala, itensDoEnvio, prepararEnvio } from '../site/js/saidas/envio-imagens.js';

// 15% mais larga que a aproximada, como as maiúsculas em negrito da Sora no canvas.
const pessimista = (t, px, peso) => 1.15 * larguraAproximada(t, px, peso);

/** Página falsa: canvas que mede com `medir` e vira um PNG de mentira, elementos achados pelo id e o compartilhar do aparelho. */
let elementos, partilhas, canvases;
function paginaFalsa({ medir = larguraAproximada, canShare = () => true, share = async () => {} } = {}) {
  elementos = []; partilhas = []; canvases = [];
  const elemento = (tag) => {
    const e = { tag, id: '', children: [], append(...c) { e.children.push(...c); }, replaceChildren(...c) { e.children = c; }, scrollIntoView() {} };
    elementos.push(e);
    return e;
  };
  elemento('main').id = 'tela';
  globalThis.document = {
    documentElement: {},
    fonts: { load: async () => {} },
    getElementById: (id) => elementos.find((e) => e.id === id) ?? null,
    createElement: (tag) => {
      if (tag !== 'canvas') return elemento(tag);
      const c = { ...canvasFalso(medir).canvas, width: 300, height: 150, toBlob: (pronto) => pronto(new Blob(['png'], { type: 'image/png' })) };
      canvases.push(c);
      return c;
    },
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true, writable: true,
    value: { canShare, share: async (dados) => { partilhas.push(dados); return share(dados); } },
  });
}
const navegadorDoNode = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
beforeEach(() => paginaFalsa());
afterEach(() => {
  delete globalThis.document; delete globalThis.getComputedStyle;
  Object.defineProperty(globalThis, 'navigator', navegadorDoNode);
});

const comGente = (n, extras = () => ({})) => {
  const d = dadosComEscala();
  d.equipe = Array.from({ length: n }, (_, i) => pessoa(`p${i + 1}`, extras(i)));
  return d;
};

const nomeLongo = (i) => ({ nome: `Maria Aparecida dos Santos ${i + 1}` });

test('itensDoEnvio: as quatro semanas em ordem; o contador vem primeiro', () => {
  const d = dadosComEscala();
  assert.deepEqual(itensDoEnvio(d, { comContador: false }).map((i) => i.arquivo),
    ['escala-semana-1.png', 'escala-semana-2.png', 'escala-semana-3.png', 'escala-semana-4.png']);
  const com = itensDoEnvio(d, { comContador: true });
  assert.equal(com[0].arquivo, 'folha-contador.png'); assert.equal(com.length, 5);
});

test('semana grande vira partes com nome em ordem', () => {
  const nomes = itensDoEnvio(comGente(25), { comContador: false }).map((i) => i.arquivo);
  assert.equal(nomes[nomes.indexOf('escala-semana-1.png') + 1], 'escala-semana-1-parte-2.png');
  assert.equal(nomes.at(-1).startsWith('escala-semana-4'), true);
});

test('com a medida do desenho na divisão, nenhuma imagem do envio entra no rodapé', () => {
  for (const d of [comGente(25), comGente(15), comGente(6), comGente(14, nomeLongo)]) {
    for (const { desenhar, folha } of itensDoEnvio(d, { comContador: false }, undefined, pessimista)) {
      conferirRodape(desenharNoFalso(desenhar, folha, pessimista));
    }
  }
});

test('o envio divide com a medida do canvas, não com a aproximada', async () => {
  // com nomes longos, 14 pessoas cabem numa folha pela aproximada, mas não pela medida 15% mais larga
  const d = comGente(14, nomeLongo);
  const esperado = itensDoEnvio(d, { comContador: false }, undefined, pessimista).map((i) => i.arquivo);
  assert.notDeepEqual(esperado, itensDoEnvio(d, { comContador: false }).map((i) => i.arquivo), 'o caso de teste precisa separar as duas medidas');
  paginaFalsa({ medir: pessimista });
  const arquivos = await envioDaEscala(d, false).pronto;
  assert.deepEqual(arquivos.map((f) => f.name), esperado);
});

test('compartilhar manda todos os arquivos de uma vez', async () => {
  const itens = itensDoEnvio(dadosComEscala(), { comContador: true });
  const envio = prepararEnvio(itens, 'Escala');
  assert.equal(await envio.compartilhar(), 'compartilhada');
  assert.equal(partilhas.length, 1);
  assert.equal(partilhas[0].files.length, itens.length);
  assert.deepEqual(partilhas[0].files.map((f) => f.name), itens.map((i) => i.arquivo));
  assert.ok(canvases.every((c) => c.width === 0 && c.height === 0), 'cada canvas é liberado depois de virar imagem');
});

test('canShare recusa o lote: recusada, e abrir para imprimir mostra todas', async () => {
  paginaFalsa({ canShare: () => false });
  const itens = itensDoEnvio(dadosComEscala(), { comContador: false });
  const envio = prepararEnvio(itens, 'Escala');
  assert.equal(await envio.compartilhar(), 'recusada');
  assert.equal(partilhas.length, 0);
  assert.equal(await envio.abrirParaImprimir('x'), true);
  const caixa = document.getElementById('imagens-prontas');
  assert.equal(caixa.children.length, itens.length);
  assert.ok(caixa.children.every((img) => img.tag === 'img' && img.src.startsWith('blob:')));
  // abrir de novo troca as imagens, sem acumular
  assert.equal(await envio.abrirParaImprimir('x'), true);
  assert.equal(document.getElementById('imagens-prontas').children.length, itens.length);
  assert.equal(elementos.filter((e) => e.id === 'imagens-prontas').length, 1);
});

test('sem canShare no aparelho também é recusa', async () => {
  paginaFalsa({ canShare: null });
  assert.equal(await prepararEnvio(itensDoEnvio(dadosComEscala(), { comContador: false }), 'Escala').compartilhar(), 'recusada');
});

test('cancelar no iPhone não é recusa', async () => {
  paginaFalsa({ share: async () => { throw Object.assign(new Error('cancelou'), { name: 'AbortError' }); } });
  assert.equal(await prepararEnvio(itensDoEnvio(dadosComEscala(), { comContador: false }), 'Escala').compartilhar(), 'cancelada');
});

test('o desenho que falha vira recusa, e abrir para imprimir devolve false', async (t) => {
  const erros = t.mock.method(console, 'error', () => {});
  const envio = prepararEnvio([{ desenhar: () => { throw new Error('falhou'); }, folha: {}, arquivo: 'a.png' }], 'Escala');
  assert.equal(await envio.pronto, null);
  assert.equal(erros.mock.calls[0].arguments[0].message, 'falhou', 'a falha fica no console');
  assert.equal(await envio.compartilhar(), 'recusada');
  assert.equal(await envio.abrirParaImprimir('x'), false);
});

test('dados novos, envio novo', async () => {
  const d1 = dadosComEscala(), e1 = envioDaEscala(d1, false), c1 = envioDaEscala(d1, true);
  assert.equal(envioDaEscala(d1, false), e1);
  assert.notEqual(c1, e1);
  const e2 = envioDaEscala(structuredClone(d1), false);
  assert.notEqual(e2, e1);
  assert.equal(envioDaEscala(d1, true), c1, 'o envio com o contador é guardado à parte');
  await Promise.all([e1.pronto, c1.pronto, e2.pronto]);
});

const desenhados = () => canvases.filter((c) => c.width === 0).length; // o canvas do desenho é liberado; o da medida, não

test('cancelar para o desenho no meio, sem erro depois', async () => {
  let desenhos = 0;
  const itens = Array.from({ length: 4 }, (_, i) => ({ desenhar: () => { if (++desenhos === 1) envio.cancelar(); }, folha: {}, arquivo: `${i}.png` }));
  const envio = prepararEnvio(itens, 'Escala');
  assert.equal(await envio.pronto, null);
  assert.equal(desenhos, 1);
  assert.equal(await envio.compartilhar(), 'recusada');
  assert.equal(await envio.abrirParaImprimir('x'), false);
});

test('o envio trocado por dados novos para de desenhar', async () => {
  const d1 = dadosComEscala(), velho = envioDaEscala(d1, false);
  const novo = envioDaEscala(structuredClone(d1), false);
  assert.equal(await velho.pronto, null);
  assert.equal((await novo.pronto).length, 4);
  assert.equal(desenhados(), 4, 'só o envio novo desenhou');
});

test('a folha do contador só começa depois do Imprimir pronto', async () => {
  const d = dadosComEscala(), escala = envioDaEscala(d, false), contador = envioDaEscala(d, true);
  assert.equal((await escala.pronto).length, 4);
  assert.equal(desenhados(), 4, 'o contador ainda não desenhou nada');
  assert.equal((await contador.pronto).length, 5);
  assert.equal(desenhados(), 9);
});

test('pedido antes da hora, o envio que espera começa já', async () => {
  const envio = prepararEnvio(itensDoEnvio(dadosComEscala(), { comContador: true }), 'Folha para o contador', new Promise(() => {}));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(canvases.length, 0, 'sem pedido, espera');
  assert.equal(await envio.compartilhar(), 'compartilhada');
  assert.equal(partilhas[0].files.length, 5);
});
