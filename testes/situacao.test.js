import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala, jornadasDe, lojaDoAtalho, pessoa } from './apoio/fixtures.js';
import { almocosIguais, assinaturaDasEntradas, dadosVazios, escalaDesatualizada, validarDados } from '../site/js/dados/formato.js';
import { gerar, situacaoDaEscala } from '../site/js/dados/situacao.js';
import { virarFolga } from '../site/js/dados/ajuste.js';
import { montarSemana } from '../site/js/motor/apresentacao.js';

const dia14 = new Date(2026, 11, 14, 9);
test('equipe vazia, ou toda fora da escala, não gera', () => {
  const d = dadosVazios(); d.loja = lojaDoAtalho('loja');
  assert.equal(situacaoDaEscala(d, dia14).porQueNao, 'equipe-vazia');
  d.equipe = [pessoa('p1', { foraDaEscala: true })];
  assert.equal(situacaoDaEscala(d, dia14).porQueNao, 'equipe-vazia');
});
test('noturno desligado: a loja com horário entre 22h e 5h fica guardada e com gerar bloqueado', () => {
  const d = dadosComEscala(); d.loja.dias[0].fecha = 1380; d.escala.entradas = assinaturaDasEntradas(d);
  const antes = structuredClone(d), s = situacaoDaEscala(d, dia14);
  assert.equal(s.podeGerar, false); assert.equal(s.porQueNao, 'noturno-suspenso');
  assert.equal(s.podeSair, false); assert.deepEqual(s.bloqueios, ['noturno-suspenso']);
  assert.deepEqual(d, antes);
  assert.equal(situacaoDaEscala(d, dia14, COM_NOTURNO).porQueNao, null);
});
test('escala desatualizada: não ajusta, não sai, só gera de novo', () => {
  const d = dadosComEscala(); d.equipe[0] = pessoa('p1', { carga: 30 }); d.jornadas = jornadasDe(d.equipe);
  const s = situacaoDaEscala(d, dia14);
  assert.deepEqual([s.desatualizada, s.podeAjustar, s.podeSair, s.podeGerar], [true, false, false, true]);
  assert.deepEqual(s.bloqueios, ['desatualizada']);
});
test('erro bloqueia a saída; falta de gente não', () => {
  const d = dadosComEscala();                               // Loja com 2 pessoas: tem aviso de cobertura
  const s = situacaoDaEscala(d, dia14);
  assert.ok(s.achados.some((a) => a.regra === 'falta-cobertura')); assert.equal(s.podeSair, true);
  const comAlmoco = d.escala.turnos.find((t) => t.intervalo); comAlmoco.fim = comAlmoco.inicio + 630;   // 9h30 de trabalho
  const s2 = situacaoDaEscala(d, dia14);
  assert.equal(s2.podeSair, false); assert.deepEqual(s2.bloqueios, ['erro']);
});
test('rascunho: sai com erro; não sai desatualizado nem sem escala', () => {
  const d = dadosComEscala();
  const t = d.escala.turnos.find((x) => x.intervalo); t.fim = t.inicio + 630;
  const s = situacaoDaEscala(d, dia14);
  assert.deepEqual([s.podeSair, s.podeRascunho], [false, true]);
  const des = dadosComEscala(); des.opcoes.domingoComercio = false;
  assert.equal(situacaoDaEscala(des, dia14).podeRascunho, false);
  assert.equal(situacaoDaEscala({ ...dadosComEscala(), escala: null }, dia14).podeRascunho, false);
});
test('quem volta semanas depois: a escala continua valendo e a semana sugerida é a de hoje', () => {
  const s = situacaoDaEscala(dadosComEscala(), new Date(2027, 0, 20, 21));   // quarta, 20/01/2027, à noite
  assert.deepEqual([s.temEscala, s.podeSair, s.primeiraSemanaNoPassado], [true, true, true]);
  assert.equal(s.semanaSugerida, '2027-01-25');
});
test('gerar guarda a assinatura e descarta os ajustes manuais', () => {
  const d = dadosComEscala(); d.escala.turnos[0].manual = true;
  assert.equal(situacaoDaEscala(d, dia14).temAjusteManual, true);
  const novo = gerar(d);
  assert.equal(escalaDesatualizada(novo), false); assert.equal(novo.escala.turnos.some((t) => t.manual), false);
});
test('lembra de salvar a cópia quando a equipe mudou depois da última', () => {
  const d = dadosComEscala(); d.equipeAlteradaEm = '2026-12-14T10:00:00'; d.copiaSalvaEm = '2026-12-13T10:00:00';
  assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, true);
  d.copiaSalvaEm = '2026-12-14T11:00:00'; assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, false);
});

test('loja com erro não gera', () => {
  const d = dadosComEscala(); d.loja.dias.forEach((x) => { x.aberto = false; });
  const s = situacaoDaEscala(d, dia14);
  assert.equal(s.porQueNao, 'loja-invalida'); assert.equal(s.podeGerar, false);
});
test('sem escala: nada sai e nada se ajusta', () => {
  const d = dadosVazios(); d.loja = lojaDoAtalho('loja'); d.equipe = [pessoa('p1')];
  const s = situacaoDaEscala(d, dia14);
  for (const campo of ['temEscala', 'desatualizada', 'podeAjustar', 'podeSair', 'temAjusteManual', 'primeiraSemanaNoPassado', 'lembrarDeSalvarCopia'])
    assert.equal(s[campo], false, campo);
  assert.deepEqual(s.achados, []); assert.deepEqual(s.bloqueios, []);
  assert.equal(s.podeGerar, true); assert.equal(s.semanaSugerida, '2026-12-14');
});
test('cópia nunca salva lembra; equipe nunca mexida depois da cópia não lembra', () => {
  const d = dadosComEscala();
  assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, true);
  d.copiaSalvaEm = '2026-12-14T11:00:00.000Z';
  assert.equal(situacaoDaEscala(d, dia14).lembrarDeSalvarCopia, false);
});
test('escala guardada com as entradas mudadas não derruba a situação', () => {
  const mudancas = {
    'segunda fechada': (d) => { d.loja.dias[0].aberto = false; },
    'todos os dias das 10h às 15h': (d) => { d.loja.dias.forEach((x) => { x.abre = 600; x.fecha = 900; }); },
    'p1 fora da escala': (d) => { d.equipe[0].foraDaEscala = true; },
    'as duas pessoas fora da escala': (d) => { d.equipe.forEach((p) => { p.foraDaEscala = true; }); },
    'p1 não pode seg, ter e qua': (d) => { d.equipe[0].naoPode = [0, 1, 2]; },
    'sete dias fechados': (d) => { d.loja.dias.forEach((x) => { x.aberto = false; }); },
    'loja fecha para o almoço': (d) => { d.loja.almocos = almocosIguais({ inicio: 720, fim: 780 }, 60); },
    'outra primeira semana': (d) => { d.opcoes.primeiraSemana = '2027-01-04'; },
    'convenção ligada': (d) => { d.opcoes.convencao = true; },
    'terceira pessoa sem nome': (d) => { d.equipe.push(pessoa('p3', { nome: '' })); },
    'pico na terça': (d) => { d.loja.dias[1].picos.push({ inicio: 720, fim: 840, pessoas: 3 }); },
  };
  for (const [nome, mudar] of Object.entries(mudancas)) {
    const d = dadosComEscala(); mudar(d);
    assert.doesNotThrow(() => situacaoDaEscala(d, dia14), nome);
    assert.equal(situacaoDaEscala(d, dia14).desatualizada, true, nome);
  }
});
test('situacaoDaEscala e gerar não mudam os dados recebidos', () => {
  const d = dadosComEscala(), antes = structuredClone(d);
  situacaoDaEscala(d, dia14); gerar(d);
  assert.deepEqual(d, antes);
});
test('a tela do passo Escala carrega sem DOM', async () => {
  assert.equal(typeof (await import('../site/js/tela/passo-escala.js')).montar, 'function');
});
test('folga feita à mão conta como ajuste manual, e gerar tira a marca', () => {
  const d = dadosComEscala();
  const dia = d.escala.turnos.find((t) => t.pessoaId === 'p1').dia;
  const f = virarFolga(d, 'p1', dia);
  assert.equal(f.escala.turnos.some((t) => t.manual), false);
  assert.equal(situacaoDaEscala(f, dia14).temAjusteManual, true);
  assert.equal('ajustada' in gerar(f).escala, false);
  assert.equal(situacaoDaEscala(gerar(f), dia14).temAjusteManual, false);
});
test('loja guardada com o sábado fechando antes de abrir: a escala guardada não derruba a situação', () => {
  const d = dadosComEscala(); d.loja.dias[5].abre = 780; d.loja.dias[5].fecha = 720;
  let s; assert.doesNotThrow(() => { s = situacaoDaEscala(d, dia14); });
  assert.deepEqual([s.podeGerar, s.porQueNao, s.podeSair], [false, 'loja-invalida', false]);
  assert.deepEqual(s.bloqueios, ['desatualizada']);   // a loja mudou: a assinatura da escala já não confere
});

// Classe de defeito: tudo o que o formato aceita (inclusive loja que fecha antes de abrir, picos soltos e
// turnos fora de ordem) precisa poder ser desenhado. Sementes fixas; serve de rede para o próximo estado estranho.
function rng(semente) {
  return () => { semente |= 0; semente = semente + 0x6D2B79F5 | 0; let t = Math.imul(semente ^ semente >>> 15, 1 | semente);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function sortearDados(semente, solto) {
  const r = rng(semente), int = (a, b) => a + Math.floor(r() * (b - a + 1)), sim = (p = 0.5) => r() < p;
  const hora = (a, b) => (solto ? int(a, b) : Math.round(int(a, b) / 30) * 30);
  const d = dadosVazios();
  d.loja.dias = Array.from({ length: 7 }, () => ({
    aberto: sim(0.8), abre: hora(0, 1439), fecha: hora(0, 2880), pessoas: int(1, 30),
    picos: Array.from({ length: int(0, 2) }, () => ({ inicio: hora(0, 2880), fim: hora(0, 2880), pessoas: int(1, 30) })),
  }));
  d.loja.almocos = almocosIguais(sim(0.3) ? { inicio: hora(0, 1440), fim: hora(0, 1440) } : null, 60);
  d.opcoes.primeiraSemana = '2026-12-14';
  d.equipe = Array.from({ length: int(1, 5) }, (_, i) => pessoa('p' + (i + 1), {
    carga: int(4, 40), folgaPreferida: sim() ? null : int(0, 6), naoPode: [0, 1, 2, 3, 4, 5, 6].filter(() => sim(0.2)), naoTrabalhaNoite: sim(0.3), foraDaEscala: sim(0.2) }));
  d.jornadas = jornadasDe(d.equipe);
  const turnos = [];
  for (const p of d.equipe) for (let dia = 0; dia < 28; dia++) {
    if (!sim(0.6)) continue;
    const inicio = hora(0, 1439), fim = Math.max(inicio + 1, hora(inicio + 1, 2880));
    const intervalo = fim - inicio >= 3 && sim() ? { inicio: inicio + 1, fim: inicio + 2 } : null;
    turnos.push({ pessoaId: p.id, dia, inicio, fim, intervalo, manual: sim() });
  }
  d.escala = { entradas: sim(0.7) ? assinaturaDasEntradas(d) : 'outra', turnos };
  return d;
}
test('tudo o que o formato aceita pode ser desenhado: situacaoDaEscala e montarSemana não lançam', () => {
  let aceitos = 0, lojaRecusada = 0;
  for (const solto of [true, false]) for (let semente = 1; semente <= 150; semente++) {
    const v = validarDados(sortearDados(semente, solto));
    if (!v.ok) continue;
    aceitos++;
    const d = v.dados, e = { loja: d.loja, equipe: d.equipe, opcoes: d.opcoes, jornadas: d.jornadas };
    for (const config of [undefined, COM_NOTURNO]) {
      const nome = `semente ${semente} ${solto ? 'solta' : 'na grade'}${config ? ' com noturno' : ''}`;
      let s; assert.doesNotThrow(() => { s = situacaoDaEscala(d, dia14, config); }, nome);
      if (!s.podeGerar && s.porQueNao === 'loja-invalida') lojaRecusada++;
      for (let semana = 0; semana < 4; semana++) assert.doesNotThrow(() => montarSemana(e, d.escala.turnos, semana, config), nome);
    }
  }
  assert.ok(aceitos > 100 && lojaRecusada > 0, `${aceitos} aceitos, ${lojaRecusada} com loja que o formato aceita e a loja recusa`);
});

test('um ajuste que cria erro marca a pessoa e o dia, e o aviso diz qual é o erro novo', async () => {
  const { marcasDeErro } = await import('../site/js/tela/vista-escala.js');
  const { errosNovos } = await import('../site/js/tela/ajuste.js');
  const { textoDosErrosNovos } = await import('../site/js/tela/mensagens.js');
  const d = dadosComEscala(), antes = situacaoDaEscala(d, dia14).achados;
  const t = d.escala.turnos.find((x) => x.intervalo); t.fim = t.inicio + 630;
  const depois = situacaoDaEscala(d, dia14).achados, novos = errosNovos(antes, depois);
  assert.ok(novos.length > 0 && novos.every((a) => a.nivel === 'erro'));
  assert.deepEqual(errosNovos(depois, depois), []);
  const marcas = marcasDeErro(depois, Math.floor(t.dia / 7));
  assert.ok(marcas.dias[t.dia % 7] > 0 && marcas.celulas.has(`${t.pessoaId}-${t.dia % 7}`));
  assert.equal(marcasDeErro(depois, (Math.floor(t.dia / 7) + 1) % 4).celulas.has(`${t.pessoaId}-${t.dia % 7}`), false);
  assert.match(textoDosErrosNovos(novos, d), /^Ajuste salvo, mas a escala passou a ter (um erro|\d+ erros): /);
});

test('almoço fixo fora do turno não gera, e volta a gerar quando corrigido', () => {
  const d = dadosComEscala();
  Object.assign(d.jornadas[0], { ciclo: [[5, 6]], horario: Array.from({ length: 7 }, () => ({ inicio: 480, fim: 1020, almoco: { inicio: 720, fim: 780 } })) });
  assert.equal(situacaoDaEscala(d, dia14).podeGerar, true);
  d.jornadas[0].horario[3].inicio = 800;
  const s = situacaoDaEscala(d, dia14);
  assert.equal(s.porQueNao, 'almoco-fixo-invalido'); assert.equal(s.podeGerar, false);
  d.jornadas[0].horario[3].inicio = 480;
  assert.equal(situacaoDaEscala(d, dia14).podeGerar, true);
});
