import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarArmazenamento } from '../site/js/dados/armazenamento.js';
import { readFileSync } from 'node:fs';
import { FORMATO, dadosVazios, escalaDesatualizada } from '../site/js/dados/formato.js';
import { dadosComEscala, memoria } from './apoio/fixtures.js';

test('dado ilegível nunca é tratado como vazio nem sobrescrito', () => {
  const s = memoria(); s.setItem('escala5x2:dados', '{quebrado');
  const a = criarArmazenamento(s);
  assert.deepEqual(a.ler(), { estado: 'ilegivel', bruto: '{quebrado' });
  assert.deepEqual(a.gravar(dadosVazios()), { ok: false, motivo: 'ilegivel' });
  assert.equal(s.getItem('escala5x2:dados'), '{quebrado');
  assert.deepEqual(a.substituir(dadosVazios()), { ok: true }); assert.equal(a.ler().estado, 'ok');
});
test('formato mais novo guardado no aparelho também não é sobrescrito', () => {
  const s = memoria(); s.setItem('escala5x2:dados', JSON.stringify({ ...dadosVazios(), formato: FORMATO + 1 }));
  assert.equal(criarArmazenamento(s).ler().estado, 'ilegivel');
});
test('dado do formato 1 guardado no aparelho abre em dia', () => {
  const copia = readFileSync(new URL('./apoio/copia-formato-1-revezamento.json', import.meta.url), 'utf8');
  const s = memoria(); s.setItem('escala5x2:dados', JSON.stringify(JSON.parse(copia).dados));
  const lido = criarArmazenamento(s).ler();
  assert.equal(lido.estado, 'ok'); assert.equal(lido.dados.formato, 3);
  assert.equal(escalaDesatualizada(lido.dados), false);
});
test('formato mais novo se distingue do texto quebrado, e o guardado continua intacto', () => {
  const novo = JSON.stringify({ ...dadosVazios(), formato: FORMATO + 1 });
  const s = memoria(); s.setItem('escala5x2:dados', novo);
  const a = criarArmazenamento(s);
  assert.deepEqual(a.ler(), { estado: 'ilegivel', bruto: novo, motivo: 'formato-novo' });
  assert.deepEqual(a.gravar(dadosVazios()), { ok: false, motivo: 'ilegivel' });
  assert.equal(s.getItem('escala5x2:dados'), novo);
  for (const outro of ['{quebrado', '[1]', JSON.stringify({ ...dadosVazios(), formato: 0 }), JSON.stringify({ formato: 1 })]) {
    s.setItem('escala5x2:dados', outro);
    assert.deepEqual(criarArmazenamento(s).ler(), { estado: 'ilegivel', bruto: outro });
  }
});
test('aparelho que não deixa gravar', () => {
  const s = memoria(); s.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); };
  const a = criarArmazenamento(s); a.ler();
  assert.deepEqual(a.gravar(dadosVazios()), { ok: false, motivo: 'sem-espaco' });
});
test('duas janelas: a segunda não grava por cima', () => {
  const s = memoria(), a = criarArmazenamento(s), b = criarArmazenamento(s);
  a.ler(); a.gravar(dadosVazios()); a.ler(); b.ler();
  const d = a.ler().dados; d.loja.nome = 'A'; assert.deepEqual(a.gravar(d), { ok: true });
  assert.deepEqual(b.gravar(dadosVazios()), { ok: false, motivo: 'mudou-em-outra-janela' });
  const atual = b.ler().dados; assert.equal(atual.loja.nome, 'A'); assert.deepEqual(b.gravar(atual), { ok: true });
});
test('apagar tudo mantém a liberação do código', () => {
  const a = criarArmazenamento(memoria());
  a.liberar(); a.ler(); a.gravar(dadosComEscala()); a.gravarSimulacao({ equipe: 3 }); a.gravarTela({ rota: 'escala' });
  a.apagarTudo();
  assert.equal(a.ler().estado, 'vazio'); assert.equal(a.lerSimulacao(), null); assert.equal(a.liberado(), true);
});

// ---- decisão 20
test('dados inválidos são recusados e o guardado fica', () => {
  const s = memoria(), a = criarArmazenamento(s);
  a.ler(); a.gravar(dadosVazios());
  const antes = s.getItem('escala5x2:dados');
  const d = dadosVazios(); d.equipe = [{ ...dadosComEscala().equipe[0], jornadas: [{ desde: null, jornadaId: 'j9', rodizio: 0 }] }];
  assert.deepEqual(a.gravar(d), { ok: false, motivo: 'invalido' });
  assert.equal(s.getItem('escala5x2:dados'), antes);
});
test('dados com buraco em lista são recusados e o guardado fica', () => {
  const s = memoria(), a = criarArmazenamento(s);
  a.ler(); a.gravar(dadosVazios());
  const antes = s.getItem('escala5x2:dados');
  const d = dadosVazios(); delete d.loja.dias[2];
  assert.deepEqual(a.gravar(d), { ok: false, motivo: 'invalido' });
  assert.equal(s.getItem('escala5x2:dados'), antes);
});
test('rev sobe a cada gravação e o rev do objeto dado é ignorado', () => {
  const s = memoria(), a = criarArmazenamento(s);
  a.ler(); const d = dadosVazios(); d.rev = 99;
  a.gravar(d); assert.equal(JSON.parse(s.getItem('escala5x2:dados')).rev, 1);
  a.gravar(d); assert.equal(a.ler().dados.rev, 2); assert.equal(d.rev, 99);
});
test('substituir por uma janela barra a outra que já tinha lido', () => {
  const s = memoria(), a = criarArmazenamento(s), b = criarArmazenamento(s);
  a.ler(); a.gravar(dadosVazios()); b.ler();
  assert.deepEqual(a.substituir(dadosVazios()), { ok: true });
  assert.deepEqual(b.gravar(dadosVazios()), { ok: false, motivo: 'mudou-em-outra-janela' });
});
test('apagar tudo sobre dado ilegível deixa vazio', () => {
  const s = memoria(); s.setItem('escala5x2:dados', '{quebrado');
  const a = criarArmazenamento(s); a.apagarTudo();
  assert.equal(a.ler().estado, 'vazio');
});
test('aparelho que recusa gravar: liberar não lança e liberado vale', () => {
  const s = memoria(); s.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); };
  const a = criarArmazenamento(s);
  a.liberar(); a.gravarTela({ rota: 'x' }); a.gravarSimulacao({ equipe: 1 });
  assert.equal(a.liberado(), true);
});
test('tela e simulação: ida e volta; texto quebrado ou não objeto dá null', () => {
  const s = memoria(), a = criarArmazenamento(s);
  s.setItem('escala5x2:tela', '{quebrado'); assert.equal(a.lerTela(), null);
  s.setItem('escala5x2:tela', '[1]'); assert.equal(a.lerTela(), null);
  a.gravarTela({ rota: 'escala', semana: 1, dia: 2 }); assert.deepEqual(a.lerTela(), { rota: 'escala', semana: 1, dia: 2 });
  a.gravarSimulacao({ equipe: 3 }); assert.deepEqual(a.lerSimulacao(), { equipe: 3 });
});
