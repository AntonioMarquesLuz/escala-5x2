import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectar, aparelhoAtual } from '../site/js/aparelho.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
const CASOS = [   // nome do navegador, toques, atalho, esperado
  [IPHONE + 'Version/18.7 Mobile/15E148 Safari/604.1', 5, false, { ios: true, safari: true, atalho: false, embutido: false }],
  [IPHONE + 'Version/18.7 Mobile/15E148 Safari/604.1', 5, true,  { ios: true, safari: true, atalho: true, embutido: false }],
  [IPHONE + 'CriOS/158.0.0.0 Mobile/15E148 Safari/604.1', 5, false, { ios: true, safari: false, atalho: false, embutido: false }],
  [IPHONE + 'Mobile/15E148 Instagram 350.0.0.0', 5, false, { ios: true, safari: true, atalho: false, embutido: true }],
  [MAC, 5, false, { ios: true, safari: true, atalho: false, embutido: false }],     // iPad se apresenta como computador
  [MAC, 0, false, { ios: false, safari: false, atalho: false, embutido: false }],
  [ANDROID, 5, false, { ios: false, safari: false, atalho: false, embutido: false }],
  [ANDROID + ' Instagram 350.0.0.0 Android', 5, false, { ios: false, safari: false, atalho: false, embutido: true }],
];
CASOS.forEach(([userAgent, maxTouchPoints, atalho, esperado], i) => test(`aparelho ${i}`, () => {
  assert.deepEqual(detectar({ userAgent, maxTouchPoints, standalone: atalho, displayStandalone: false }), esperado);
}));

// ---- decisão 12
const sinais = (userAgent, extra = {}) => ({ userAgent, maxTouchPoints: 5, standalone: false, displayStandalone: false, ...extra });
test('iPad que se diz iPad', () => {
  assert.equal(detectar(sinais('Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) Version/18.7 Safari/604.1')).ios, true);
});
test('outros navegadores no iPhone não são Safari', () => {
  for (const m of ['EdgiOS/120', 'FxiOS/120', 'OPiOS/16']) assert.equal(detectar(sinais(IPHONE + m + ' Mobile/15E148')).safari, false, m);
});
test('navegador embutido', () => {
  for (const m of [' ; wv) Version/4.0', ' WhatsApp/2.24', ' [FBAN/FBIOS;FBAV/450.0]']) assert.equal(detectar(sinais(ANDROID + m)).embutido, true, m);
  assert.equal(detectar(sinais(ANDROID.replace('K)', 'K; wv)'))).embutido, true);
});
test('atalho pelo modo de exibição', () => {
  assert.equal(detectar(sinais(IPHONE, { displayStandalone: true })).atalho, true);
});
test('sem sinais: tudo falso e sem erro', () => {
  assert.deepEqual(detectar({}), { ios: false, safari: false, atalho: false, embutido: false });
});
test('aparelhoAtual no Node devolve as quatro chaves booleanas', () => {
  const r = aparelhoAtual();
  assert.deepEqual(Object.keys(r).sort(), ['atalho', 'embutido', 'ios', 'safari']);
  for (const v of Object.values(r)) assert.equal(typeof v, 'boolean');
});
