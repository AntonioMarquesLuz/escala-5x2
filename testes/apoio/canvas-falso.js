// Canvas falso para os testes do desenho: mede com uma função dada e guarda o que foi escrito e traçado.
import assert from 'node:assert/strict';
import { ALTURA, MARGEM, RODAPE, larguraAproximada } from '../../site/js/saidas/folha.js';

/** Canvas falso: mede com `medir` (a medida aproximada, ou outra) e guarda cada texto escrito e cada traço. */
export function canvasFalso(medir = larguraAproximada) {
  const r = { textos: [], tracos: [], imagens: 0 };
  let px = 10, peso = 400, ponto = null, fonte = '';
  const ctx = {
    get font() { return fonte; },
    set font(f) { fonte = f; [, peso, px] = /(\d+) (\d+(?:\.\d+)?)px/.exec(f).map(Number); },
    measureText: (t) => ({ width: medir(t, px, peso) }),
    fillText(t, x, y) { r.textos.push({ t, x, y, px, alinhar: ctx.textAlign, base: ctx.textBaseline, largura: medir(t, px, peso) }); },
    beginPath() {}, moveTo(x, y) { ponto = [x, y]; }, lineTo(x, y) { r.tracos.push([...ponto, x, y]); ponto = [x, y]; },
    stroke() {}, fillRect() {}, strokeRect() {}, setLineDash() {}, drawImage() { r.imagens++; },
  };
  return { canvas: { getContext: () => ctx }, r };
}
export function desenharNoFalso(desenhar, folha, medir) {
  const { canvas, r } = canvasFalso(medir);
  globalThis.document = { documentElement: {} };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  try { desenhar(canvas, folha); } finally { delete globalThis.document; delete globalThis.getComputedStyle; }
  return r;
}
// Só a tabela tem traços verticais: o mais baixo deles é o fim da tabela, que não pode entrar no rodapé.
export function conferirRodape(r) {
  const fimDaTabela = Math.max(...r.tracos.filter(([xa, , xb]) => xa === xb).map(([, ya, , yb]) => Math.max(ya, yb)));
  assert.ok(!(fimDaTabela > ALTURA - MARGEM - RODAPE), `a tabela termina em ${fimDaTabela} e entra no rodapé`);
}
