import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONVERSORES, FORMATO, almocosIguais, assinaturaDasEntradas, converter, dadosVazios, escalaDesatualizada, validarDados } from '../site/js/dados/formato.js';
import { abrirCopia } from '../site/js/dados/copia.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { dadosComEscala, jornadasDe, pessoa } from './apoio/fixtures.js';

test('mudar as horas da jornada desatualiza; renomear a jornada, a pessoa e a loja não', () => {
  const d = dadosComEscala();
  assert.equal(escalaDesatualizada(d), false);
  d.jornadas[0].semanalH = 30; assert.equal(escalaDesatualizada(d), true);
  d.jornadas[0].semanalH = 40; assert.equal(escalaDesatualizada(d), false);
  d.jornadas[0].nome = 'Outra';
  d.equipe[0].nome = 'Ana Paula'; d.equipe[0].funcao = 'Caixa'; d.loja.nome = 'Outra';
  assert.equal(escalaDesatualizada(d), false);
});
test('jornada nova que ninguém usa não desatualiza; mudar a horas de jornada usada, sim', () => {
  const d = dadosComEscala();
  d.jornadas.push({ id: 'j9', nome: 'Nova', tipo: '5x2', semanalH: 30 });
  assert.equal(escalaDesatualizada(d), false);
  d.jornadas[1].semanalH = 20; assert.equal(escalaDesatualizada(d), false);
  d.jornadas.pop();
  assert.equal(escalaDesatualizada(d), false);
  d.jornadas[0].semanalH = 30; assert.equal(escalaDesatualizada(d), true);
});
const MUDANCAS = [
  (d) => { d.loja.dias[0].fecha = 1140; }, (d) => { d.loja.dias[0].pessoas = 2; },
  (d) => { d.loja.dias[0].picos = [{ inicio: 660, fim: 900, pessoas: 2 }]; },
  (d) => { d.loja.almocos[2].fechaAlmoco = { inicio: 720, fim: 780 }; }, (d) => { d.loja.almocos[3].almocoRevezamento = 90; },
  (d) => { d.equipe[0].folgaPreferida = 2; }, (d) => { d.equipe[0].naoPode = [3]; },
  (d) => { d.equipe[0].naoTrabalhaNoite = true; }, (d) => { d.equipe[0].foraDaEscala = true; },
  (d) => { d.equipe.push(pessoa('p3')); }, (d) => { d.equipe.pop(); },
  (d) => { d.opcoes.domingoComercio = false; }, (d) => { d.opcoes.convencao = true; },
  (d) => { d.opcoes.primeiraSemana = '2026-12-21'; },
  (d) => { d.jornadas[0].semanalH = 30; },
  (d) => { d.equipe[0].jornadas.push({ desde: '2026-12-28', jornadaId: 'j1', rodizio: 0 }); },   // só o histórico muda
];
MUDANCAS.forEach((mudar, i) => test(`o que o gerador lê desatualiza a escala (${i})`, () => {
  const d = dadosComEscala(); mudar(d); assert.equal(escalaDesatualizada(d), true);
}));
test('almocoPorDia não desatualiza', () => {
  const d = dadosComEscala(); d.loja.almocoPorDia = true; assert.equal(escalaDesatualizada(d), false);
});
test('nome é limpo, aparado e limitado', () => {
  const d = dadosVazios(); d.equipe = [pessoa('p1', { nome: '  <b>Ana</b>\n' + 'x'.repeat(200) })];
  const r = validarDados(d);
  assert.equal(r.ok, true); assert.equal(r.dados.equipe[0].nome.length, 60);
  assert.ok(r.dados.equipe[0].nome.startsWith('<b>Ana</b> x'));
  d.equipe = [pessoa('p1', { nome: '😀'.repeat(70) })];
  assert.equal(validarDados(d).dados.equipe[0].nome, '😀'.repeat(60));
});
test('campo desconhecido sai; estrutura errada é recusada; horário noturno fica', () => {
  assert.equal('intruso' in validarDados({ ...dadosVazios(), intruso: 1 }).dados, false);
  const errados = [
    (d) => { d.equipe = Array.from({ length: 31 }, (_, i) => pessoa('p' + i)); },
    (d) => { d.equipe = [pessoa('p1', { carga: 9 })]; }, (d) => { d.equipe = [pessoa('p1')]; d.jornadas[0].semanalH = 43; },
    (d) => { d.loja.dias.pop(); }, (d) => { d.equipe = [pessoa('p1'), pessoa('p1')]; },
  ];
  for (const errar of errados) { const d = dadosVazios(); errar(d); assert.deepEqual(validarDados(d), { ok: false, erro: 'invalido' }); }
  const semDono = dadosComEscala(); assert.equal(validarDados(semDono).ok, true);
  semDono.escala.turnos[0].pessoaId = 'p9';                  // turno de pessoa que não existe
  assert.deepEqual(validarDados(semDono), { ok: false, erro: 'invalido' });
  const bar = dadosVazios(); bar.loja.dias[0] = { aberto: true, abre: 1080, fecha: 1560, pessoas: 1, picos: [] };
  assert.deepEqual(validarDados(bar).dados.loja.dias[0], bar.loja.dias[0]);
});
test('formato mais novo é recusado; formato antigo é convertido', () => {
  assert.deepEqual(converter({ ...dadosVazios(), formato: FORMATO + 1 }), { ok: false, erro: 'formato-novo' });
  const r = converter({ ...dadosVazios(), formato: 2 }, { formatoAtual: 3, conversores: { 2: (d) => ({ ...d, formato: 3 }) } });
  assert.equal(r.ok, true); assert.equal(r.dados.formato, 3);
});

// ---- decisão 20
const INVALIDOS = {
  'não é objeto': () => 'texto',
  'formato novo': (d) => { d.formato = FORMATO + 1; },
  'rev negativo': (d) => { d.rev = -1; },
  'abre fracionado': (d) => { d.loja.dias[0].abre = 480.5; },
  'dia com 0 pessoas': (d) => { d.loja.dias[0].pessoas = 0; },
  'revezamento 75': (d) => { d.loja.almocos[0].almocoRevezamento = 75; },
  'almocos com 6 dias': (d) => { d.loja.almocos.pop(); },
  'almocoPorDia 1': (d) => { d.loja.almocoPorDia = 1; },
  'id x1': (d) => { d.equipe = [pessoa('x1')]; },
  'naoPode 7': (d) => { d.equipe = [pessoa('p1', { naoPode: [7] })]; },
  'folgaPreferida 7': (d) => { d.equipe = [pessoa('p1', { folgaPreferida: 7 })]; },
  'terça como primeira semana': (d) => { d.opcoes.primeiraSemana = '2026-12-15'; },
  'data inexistente': (d) => { d.opcoes.primeiraSemana = '2026-02-30'; },
  'copiaSalvaEm fora do padrão': (d) => { d.copiaSalvaEm = 'ontem'; },
  ...Object.fromEntries(Object.entries({
    'sem jornadas': (d) => { d.jornadas = []; },
    'jornada com id x1': (d) => { d.jornadas[0].id = 'x1'; },
    'ids de jornada repetidos': (d) => { d.jornadas.push({ ...d.jornadas[0], nome: 'Outra' }); },
    'semanalH 3,5': (d) => { d.jornadas[0].semanalH = 3.5; },
    'semanalH 42,5': (d) => { d.jornadas[0].semanalH = 42.5; },
    'semanalH 37,25': (d) => { d.jornadas[0].semanalH = 37.25; },
    'semanalH em texto': (d) => { d.jornadas[0].semanalH = '40'; },
    'tipo 12x36': (d) => { d.jornadas[0].tipo = '12x36'; },
    'período de jornada que não existe': (d) => { d.equipe[0].jornadas[0].jornadaId = 'j9'; },
    'primeiro período com data': (d) => { d.equipe[0].jornadas[0].desde = '2026-12-14'; },
    'segundo período sem data': (d) => { d.equipe[0].jornadas.push({ desde: null, jornadaId: 'j1', rodizio: 0 }); },
    'troca numa terça': (d) => { d.equipe[0].jornadas.push({ desde: '2026-12-15', jornadaId: 'j1', rodizio: 0 }); },
    'duas trocas na mesma data': (d) => { d.equipe[0].jornadas.push(
      { desde: '2026-12-14', jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-14', jornadaId: 'j1', rodizio: 0 }); },
    'trocas fora de ordem': (d) => { d.equipe[0].jornadas.push(
      { desde: '2026-12-21', jornadaId: 'j1', rodizio: 0 }, { desde: '2026-12-14', jornadaId: 'j1', rodizio: 0 }); },
    'rodízio 8': (d) => { d.equipe[0].jornadas[0].rodizio = 8; },
    'pessoa sem jornadas': (d) => { d.equipe[0].jornadas = []; },
  }).map(([nome, errar]) => [nome, (d) => { d.equipe = [pessoa('p1')]; errar(d); }])),
};
for (const [nome, errar] of Object.entries(INVALIDOS)) test(`inválido: ${nome}`, () => {
  const d = dadosVazios(); const r = errar(d);
  assert.deepEqual(validarDados(r === undefined ? d : r), { ok: false, erro: 'invalido' });
});
const TURNO_RUIM = {
  'dia 28': (t) => { t.dia = 28; },
  'fim igual ao início': (t) => { t.fim = t.inicio; },
  'intervalo começando no início do turno': (t) => { t.intervalo = { inicio: t.inicio, fim: t.inicio + 60 }; },
};
for (const [nome, errar] of Object.entries(TURNO_RUIM)) test(`inválido: turno com ${nome}`, () => {
  const d = dadosComEscala(); errar(d.escala.turnos[0]);
  assert.deepEqual(validarDados(d), { ok: false, erro: 'invalido' });
});
test('inválido: escala sem primeira semana, entradas numérica, dois turnos no mesmo dia', () => {
  let d = dadosComEscala(); d.opcoes.primeiraSemana = '';
  assert.deepEqual(validarDados(d), { ok: false, erro: 'invalido' });
  d = dadosComEscala(); d.escala.entradas = 5;
  assert.deepEqual(validarDados(d), { ok: false, erro: 'invalido' });
  d = dadosComEscala(); d.escala.turnos.push({ ...d.escala.turnos[0] });
  assert.deepEqual(validarDados(d), { ok: false, erro: 'invalido' });
});
test('estado que a tela mostra como erro continua válido', () => {
  const d = dadosVazios();
  d.loja.dias[0] = { aberto: true, abre: 600, fecha: 300, pessoas: 1, picos: [{ inicio: 100, fim: 50, pessoas: 2 }] };
  d.loja.dias[1] = { aberto: true, abre: 480, fecha: 1080, pessoas: 1, picos: [{ inicio: 1200, fim: 1260, pessoas: 2 }] };
  d.loja.almocos[0].fechaAlmoco = { inicio: 720, fim: 750 };
  const r = validarDados(d);
  assert.equal(r.ok, true); assert.deepEqual(r.dados.loja, d.loja);
});
test('limites do formato só podem alargar: equipe de 30, jornadas de 4 h e de 42 h, 30 jornadas e 30 pessoas por faixa continuam válidos', () => {
  const d = dadosVazios();
  d.equipe = Array.from({ length: 30 }, (_, i) => pessoa(`p${i + 1}`, { carga: i === 0 ? 4 : 42 }));
  d.jornadas = jornadasDe(d.equipe);
  d.loja.dias[0] = { aberto: true, abre: 480, fecha: 1080, pessoas: 30, picos: [{ inicio: 600, fim: 720, pessoas: 30 }] };
  assert.equal(validarDados(d).ok, true);
  d.jornadas.push(...Array.from({ length: 28 }, (_, i) => ({ id: `j${100 + i}`, nome: 'x', tipo: '5x2', semanalH: 20 })));
  assert.equal(validarDados(d).ok, true);
});
test('naoPode sai em ordem, sem repetição', () => {
  const d = dadosVazios(); d.equipe = [pessoa('p1', { naoPode: [3, 1, 3] })];
  assert.deepEqual(validarDados(d).dados.equipe[0].naoPode, [1, 3]);
});
test('campo desconhecido sai em dia e turno; nada é compartilhado com o original', () => {
  const d = dadosComEscala(); d.loja.dias[0].x = 1; d.escala.turnos[0].y = 2;
  const r = validarDados(d);
  assert.equal('x' in r.dados.loja.dias[0], false); assert.equal('y' in r.dados.escala.turnos[0], false);
  assert.notEqual(r.dados.loja.dias[0], d.loja.dias[0]); assert.notEqual(r.dados.escala.turnos, d.escala.turnos);
});
test('dadosVazios e dadosComEscala passam e voltam iguais', () => {
  for (const d of [dadosVazios(), dadosComEscala()]) assert.deepEqual(validarDados(d), { ok: true, dados: d });
  assert.equal(dadosVazios().formato, FORMATO);
  assert.notEqual(dadosVazios().loja.dias[0], dadosVazios().loja.dias[0]);
});
test('converter: entradas inválidas, passo sem função, função que falha, número esquecido', () => {
  const inv = { ok: false, erro: 'invalido' };
  assert.deepEqual(converter('x'), inv);
  assert.deepEqual(converter({ formato: 0 }), inv);
  assert.deepEqual(converter({ formato: 1.5 }), inv);
  assert.deepEqual(converter({ formato: 2 }, { formatoAtual: 3, conversores: {} }), inv);
  assert.deepEqual(converter({ formato: 2 }, { formatoAtual: 3, conversores: { 2: () => { throw new Error('x'); } } }), inv);
  const original = { formato: 1 };
  const r = converter(original, { formatoAtual: 4, conversores: { 1: (d) => ({ ...d }), 2: (d) => ({ ...d }), 3: (d) => ({ ...d }) } });
  assert.equal(r.dados.formato, 4); assert.equal(original.formato, 1);
});
test('formato 3: os conversores do 1 e do 2', () => {
  assert.equal(FORMATO, 3);
  assert.deepEqual(Object.keys(CONVERSORES), ['1', '2']);
});
const formato1 = (d, fechaAlmoco, almocoRevezamento) => {
  const { almocos, almocoPorDia, ...loja } = d.loja;
  const { jornadas, ...resto } = d;
  return { ...resto, formato: 1, equipe: d.equipe.map(({ jornadas: _, ...p }) => ({ ...p, carga: 40 })), loja: { ...loja, fechaAlmoco, almocoRevezamento } };
};
test('conversor 1 → 2: o almoço único vira o mesmo nos 7 dias', () => {
  const r = converter(formato1(dadosVazios(), { inicio: 720, fim: 780 }, 90));
  assert.equal(r.ok, true); assert.equal(r.dados.formato, 3);
  assert.deepEqual(r.dados.loja.almocos, almocosIguais({ inicio: 720, fim: 780 }, 90));
  assert.equal(r.dados.loja.almocoPorDia, false);
  assert.equal('fechaAlmoco' in r.dados.loja, false); assert.equal('almocoRevezamento' in r.dados.loja, false);
  assert.equal(validarDados(r.dados).ok, true);
  assert.notEqual(r.dados.loja.almocos[0], r.dados.loja.almocos[1]);
  assert.notEqual(r.dados.loja.almocos[0].fechaAlmoco, r.dados.loja.almocos[1].fechaAlmoco);
});
const copiaFormato1 = (nome) => readFileSync(new URL(`./apoio/copia-formato-1-${nome}.json`, import.meta.url), 'utf8');
test('cópia do formato 1 abre em dia e gera a mesma escala', () => {
  for (const nome of ['fechamento', 'revezamento']) {
    const texto = copiaFormato1(nome), r = abrirCopia(texto, texto.length);
    assert.equal(r.ok, true, nome);
    assert.equal(escalaDesatualizada(r.dados), false, nome);
    assert.deepEqual(gerarEscala(r.dados), r.dados.escala.turnos, nome);
    if (nome === 'fechamento') assert.deepEqual(r.dados.loja.almocos[2].fechaAlmoco, { inicio: 720, fim: 780 });
    else assert.ok(r.dados.loja.almocos.every((a) => a.almocoRevezamento === 90));
  }
});
test('formato 1 com ajuste à mão continua em dia; entradas velhas continuam desatualizadas', () => {
  const env = JSON.parse(copiaFormato1('fechamento'));
  env.dados.escala.ajustada = true; env.dados.escala.turnos[0].manual = true;
  let texto = JSON.stringify(env), r = abrirCopia(texto, texto.length);
  assert.equal(r.dados.escala.ajustada, true); assert.equal(r.dados.escala.turnos[0].manual, true);
  assert.equal(escalaDesatualizada(r.dados), false);
  assert.deepEqual(r.dados.escala.turnos, env.dados.escala.turnos);
  env.dados.escala.entradas = 'velha';
  texto = JSON.stringify(env); r = abrirCopia(texto, texto.length);
  assert.equal(escalaDesatualizada(r.dados), true);
});
test('assinatura: ordem fixa independe da criação dos objetos', () => {
  const d = dadosComEscala();
  const invertido = { ...d, equipe: d.equipe.map((p) => Object.fromEntries(Object.entries(p).reverse())) };
  assert.equal(assinaturaDasEntradas(invertido), assinaturaDasEntradas(d));
  assert.equal(escalaDesatualizada({ ...d, escala: null }), false);
});

// ---- buraco em lista, -0, recusa congelada, entrada intacta
const COM_BURACO = {
  'dia': (d) => { delete d.loja.dias[2]; },
  'dias novos': (d) => { d.loja.dias = new Array(7); },
  'pico': (d) => { d.loja.dias[0].picos = new Array(1); },
  'naoPode': (d) => { d.equipe = [pessoa('p1', { naoPode: new Array(1) })]; },
  'turnos': (d) => { delete d.escala.turnos[0]; },
  'almocos': (d) => { delete d.loja.almocos[3]; },
};
for (const [nome, errar] of Object.entries(COM_BURACO)) test(`inválido: buraco em ${nome}`, () => {
  const d = nome === 'turnos' ? dadosComEscala() : dadosVazios(); errar(d);
  assert.deepEqual(validarDados(d), { ok: false, erro: 'invalido' });
});
test('-0 sai como 0', () => {
  const d = dadosVazios(); d.loja.dias[0].abre = -0;
  const r = validarDados(d);
  assert.equal(r.ok, true); assert.ok(Object.is(r.dados.loja.dias[0].abre, 0));
});
test('a recusa é congelada', () => assert.ok(Object.isFrozen(validarDados(1))));
test('validarDados não muda o que recebe', () => {
  const bom = dadosComEscala(), ruim = dadosVazios(); ruim.equipe = [pessoa('p1', { carga: 9 })];
  for (const d of [bom, ruim]) { const antes = structuredClone(d); validarDados(d); assert.deepEqual(d, antes); }
});
test('a marca de ajuste manual passa; qualquer outro valor sai', () => {
  const d = dadosComEscala(); d.escala.ajustada = true;
  assert.deepEqual(validarDados(d), { ok: true, dados: d });
  for (const outro of [false, 1, 'sim', null]) {
    d.escala.ajustada = outro;
    const r = validarDados(d);
    assert.equal(r.ok, true);
    assert.equal('ajustada' in r.dados.escala, false, String(outro));
  }
});
