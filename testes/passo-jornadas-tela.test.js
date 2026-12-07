import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { CONFIG } from '../site/js/config.js';
import { horarioPadrao, validarJornada } from '../site/js/dados/jornadas.js';
import { textoDoDiaDaLoja, textoDoHorarioDaLoja } from '../site/js/dados/loja.js';
import { gerarEscala } from '../site/js/motor/gerador/index.js';
import { montar } from '../site/js/tela/passo-jornadas.js';

let desinstalar, ctx;
const $ = (id) => document.getElementById(id);
const montarDe = (c) => document.body.replaceChildren(...montar(c));
const clicar = (id) => $(id).dispatch('click');
const marcar = (id, v) => { $(id).checked = v; $(id).dispatch('change'); };
const digitar = (id, v) => { $(id).value = v; $(id).dispatch('change'); };

beforeEach(() => {
  desinstalar = instalarDom();
  ctx = {
    dados: dadosComEscala(), config: COM_NOTURNO, hoje: () => new Date('2026-12-10T12:00'), rota: '#/jornadas',
    ir(r) { ctx.rota = r; },
    mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; },
  };
  montarDe(ctx);
});
afterEach(() => desinstalar());

test('o cartão mostra nome, tipo, horas e quantas pessoas usam', () => {
  const t = $('cabecalho-jornada-j1').textContent;
  assert.match(t, /Jornada padrão/);
  assert.match(t, /5x2 · 40h por semana · 2 pessoas/);
});

test('Excluir: desabilitado na jornada em uso; habilitado na que ninguém usa', async () => {
  assert.ok($('excluir-jornada-j1').hasAttribute('disabled'));
  clicar('incluir-jornada');
  assert.equal(ctx.dados.jornadas.length, 2);
  montarDe(ctx);
  assert.ok(!$('excluir-jornada-j2').hasAttribute('disabled'));
  clicar('excluir-jornada-j2');
  document.body.querySelector('dialog.confirmacao button.destrutivo').dispatch('click');
  await new Promise(setImmediate);
  assert.deepEqual(ctx.dados.jornadas.map((j) => j.id), ['j1']);
});

test('horas: 37,5 grava; 43 e abc voltam ao guardado com erro', () => {
  digitar('jornada-horas-j1', '37,5');
  assert.equal(ctx.dados.jornadas[0].semanalH, 37.5);
  assert.equal($('jornada-horas-j1').value, '37,5');
  for (const ruim of ['43', 'abc']) {
    digitar('jornada-horas-j1', ruim);
    assert.equal(ctx.dados.jornadas[0].semanalH, 37.5);
    assert.equal($('jornada-horas-j1').value, '37,5');
    assert.notEqual($('jornada-horas-j1-erro').textContent, '');
  }
});

test('42 h sem convenção mostra o aviso do acordo, sem impedir salvar', () => {
  digitar('jornada-horas-j1', '42');
  assert.equal(ctx.dados.jornadas[0].semanalH, 42);
  assert.ok($('avisos-jornada-j1').textContent.includes(COM_NOTURNO.textos.semAcordo));
});

test('Duplicar cria a cópia', () => {
  clicar('duplicar-jornada-j1');
  assert.deepEqual(ctx.dados.jornadas[1], { id: 'j2', nome: 'Jornada padrão (cópia)', tipo: '5x2', semanalH: 40, ciclo: null, horario: null, horarioPorDia: false });
});

test('quatro passos, Jornadas em segundo', () => {
  const links = document.body.querySelectorAll('nav.indicador-passos a');
  assert.deepEqual(links.map((a) => a.textContent), ['1. Loja', '2. Jornadas', '3. Equipe', '4. Escala']);
  assert.equal(links[1].getAttribute('aria-current'), 'step');
});

const comCicloGravado = (ciclo = [[5, 6]]) => {
  Object.assign(ctx.dados.jornadas[0], { ciclo, horario: horarioPadrao() });
  ctx.dados.loja.inicioDoCiclo = '2026-12-14';
  montarDe(ctx);
};

test('Ciclo fixo grava ciclo, horário padrão e o início do ciclo', () => {
  digitar('jornada-folgas-j1', 'ciclo');
  const j = ctx.dados.jornadas[0];
  assert.deepEqual(j.ciclo, [[5, 6]]);
  assert.deepEqual(j.horario, horarioPadrao());
  assert.equal(ctx.dados.loja.inicioDoCiclo, '2026-12-14');
  montarDe(ctx);
  assert.equal($('inicio-do-ciclo').value, '2026-12-14');
  assert.equal($('jornada-efetiva-j1').textContent, 'Jornada efetiva: semana 1 do ciclo, 40h');
});

test('grade: a 3ª folga é recusada e a semana incompleta não grava', () => {
  comCicloGravado();
  marcar('folga-j1-0-2', true);
  assert.equal($('folga-j1-0-2').checked, false);
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[5, 6]]);
  assert.match($('ciclo-j1-msg').textContent, /exatamente 2 folgas/);
  marcar('folga-j1-0-5', false);
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[5, 6]]);
  assert.match($('ciclo-j1-msg').textContent, /semana 1/);
  marcar('folga-j1-0-2', true);
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[2, 6]]);
  assert.equal($('ciclo-j1-msg').textContent, '');
});

test('semanas no ciclo e folga fixa aos domingos', () => {
  comCicloGravado();
  digitar('jornada-semanas-j1', '3');
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[5, 6], [5, 6], [5, 6]]);
  assert.ok($('folga-j1-2-6'));
  comCicloGravado([[2, 3]]);
  marcar('jornada-domingo-j1', true);
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[2, 6]]);
  marcar('jornada-domingo-j1', false);
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[2, 6]]);
  assert.equal($('folga-j1-0-6').checked, false);
});

test('horário: mesmo todos os dias e cada dia separado', () => {
  comCicloGravado();
  digitar('jornada-entrada-j1', '09:00');
  assert.deepEqual(ctx.dados.jornadas[0].horario.map((h) => h.inicio), Array(7).fill(540));
  marcar('jornada-mesmo-horario-j1', false);
  assert.equal(ctx.dados.jornadas[0].horarioPorDia, true);
  assert.ok($('jornada-saida-j1-5'));
  digitar('jornada-saida-j1-5', '13:00');
  assert.equal(ctx.dados.jornadas[0].horario[5].fim, 780);
  assert.equal(ctx.dados.jornadas[0].horario[4].fim, 1020);
  digitar('jornada-saida-j1-5', '07:00');
  assert.equal(ctx.dados.jornadas[0].horario[5].fim, 420 + 1440);
  marcar('jornada-mesmo-horario-j1', true);
  assert.deepEqual(ctx.dados.jornadas[0].horario[5], ctx.dados.jornadas[0].horario[0]);
});

test('horário fora de minimo..maximo sem o noturno volta ao guardado', () => {
  ctx.config = CONFIG;
  comCicloGravado();
  digitar('jornada-entrada-j1', '03:00');
  assert.equal(ctx.dados.jornadas[0].horario[0].inicio, 480);
  assert.equal($('jornada-entrada-j1').value, '08:00');
  assert.equal($('jornada-horario-j1-msg').textContent, CONFIG.textos.noturnoEmBreve);
  assert.equal($('jornada-entrada-j1').getAttribute('aria-invalid'), 'true');
  assert.equal($('jornada-entrada-j1').getAttribute('aria-describedby'), 'jornada-horario-j1-msg');
  digitar('jornada-entrada-j1', '09:00');
  assert.equal($('jornada-entrada-j1').getAttribute('aria-invalid'), null);
  assert.equal($('jornada-entrada-j1').getAttribute('aria-describedby'), null);
  assert.equal($('jornada-horario-j1-msg').textContent, '');
});

test('o erro de hora some ao trocar "Mesmo horário todos os dias"', () => {
  ctx.config = CONFIG;
  comCicloGravado();
  digitar('jornada-entrada-j1', '03:00');
  assert.notEqual($('jornada-horario-j1-msg').textContent, '');
  marcar('jornada-mesmo-horario-j1', false);
  assert.equal($('jornada-horario-j1-msg').textContent, '');
});

test('a grade de folgas tem legenda e cabeçalhos de coluna e de linha', () => {
  comCicloGravado();
  const grade = document.body.querySelector('table.grade-ciclo');
  assert.equal(grade.querySelector('caption').textContent, 'Folgas de cada semana');
  const cabecalhos = grade.querySelectorAll('thead th');
  assert.equal(cabecalhos.length, 8);
  assert.ok(cabecalhos.every((th) => th.getAttribute('scope') === 'col'));
  assert.equal(grade.querySelector('tbody th').getAttribute('scope'), 'row');
});

test('avisos do ciclo na jornada', () => {
  comCicloGravado([[0, 1]]);
  const t = $('avisos-jornada-j1').textContent;
  assert.match(t, /loja fecha \(Domingo\)/);
  assert.match(t, /fora do horário da loja \(Sábado\)/);
});

test('início do ciclo só numa segunda-feira', () => {
  comCicloGravado();
  digitar('inicio-do-ciclo', '2026-12-15');
  assert.equal($('inicio-do-ciclo').value, '2026-12-14');
  assert.equal($('inicio-do-ciclo-erro').textContent, 'escolha uma segunda-feira');
  digitar('inicio-do-ciclo', '2026-12-21');
  assert.equal(ctx.dados.loja.inicioDoCiclo, '2026-12-21');
  assert.equal($('inicio-do-ciclo-erro').textContent, '');
});

const responder = async (cls) => {
  await new Promise(setImmediate);
  document.body.querySelector(`dialog.confirmacao ${cls}`).dispatch('click');
  await new Promise(setImmediate);
};

test('"O gerador escolhe" pergunta antes e, confirmado, tira ciclo e horário', async () => {
  comCicloGravado();
  digitar('jornada-folgas-j1', 'gerador');
  assert.match(document.body.querySelector('dialog.confirmacao').textContent, /folgas do ciclo e o horário fixo/);
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[5, 6]]);   // ainda não mudou
  await responder('button.destrutivo');
  assert.equal(ctx.dados.jornadas[0].ciclo, null);
  assert.equal(ctx.dados.jornadas[0].horario, null);
  montarDe(ctx);
  assert.equal($('jornada-semanas-j1'), null);
  assert.equal($('inicio-do-ciclo'), null);
});

test('"O gerador escolhe": cancelar não muda nada e o campo volta para "Ciclo fixo"', async () => {
  comCicloGravado([[0, 6]]);
  digitar('jornada-folgas-j1', 'gerador');
  await responder('button');
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[0, 6]]);
  assert.deepEqual(ctx.dados.jornadas[0].horario, horarioPadrao());
  assert.equal($('jornada-folgas-j1').value, 'ciclo');
});

test('jornada com ciclo e sem horário (cópia editada à mão) abre mostrando o ciclo', () => {
  Object.assign(ctx.dados.jornadas[0], { ciclo: [[5, 6]], horario: null });
  ctx.dados.loja.inicioDoCiclo = '2026-12-14';
  assert.doesNotThrow(() => montarDe(ctx));
  assert.ok($('jornada-semanas-j1'));
  assert.equal($('jornada-entrada-j1'), null);
});

test('horário fixo mostra o horário da loja', () => {
  comCicloGravado();
  const p = $('jornada-horario-loja-j1');
  assert.equal(p.textContent, textoDoHorarioDaLoja(ctx.dados.loja));
  assert.equal(p.closest('.horario-fixo'), null);
  marcar('jornada-mesmo-horario-j1', false);
  for (let d = 0; d < 7; d++) {
    const grupo = $(`jornada-entrada-j1-${d}`).closest('fieldset');
    assert.ok(grupo.querySelectorAll('p.ajuda').some((a) => a.textContent === textoDoDiaDaLoja(ctx.dados.loja, d)));
  }
});

test('almoço fixo: desmarcado por padrão; marcar grava o intervalo da loja nos 7 dias e desmarcar grava null', () => {
  comCicloGravado();
  assert.equal($('jornada-almoco-fixo-j1').checked, false);
  assert.equal($('jornada-almoco-inicio-j1'), null);
  assert.match($('jornada-mesmo-horario-j1').closest('.horario-fixo').children[0].textContent, /ou um horário fixo, se marcado abaixo$/);
  marcar('jornada-almoco-fixo-j1', true);
  assert.ok(ctx.dados.jornadas[0].horario.every((h) => h.almoco?.fim - h.almoco?.inicio >= 60));
  assert.equal($('jornada-almoco-inicio-j1').value, '12:00');
  digitar('jornada-almoco-inicio-j1', '12:30');
  assert.equal($('jornada-horario-j1-msg').textContent, '');
  assert.ok(ctx.dados.jornadas[0].horario.every((h) => h.almoco.inicio === 750 && h.almoco.fim === 810));
  marcar('jornada-almoco-fixo-j1', false);
  assert.ok(ctx.dados.jornadas[0].horario.every((h) => h.almoco === null));
  assert.equal($('jornada-almoco-inicio-j1'), null);
});

test('almoço fixo: "Almoço das" move o almoço inteiro; "até" muda só o fim', () => {
  comCicloGravado();
  marcar('jornada-almoco-fixo-j1', true);
  digitar('jornada-almoco-inicio-j1', '12:30');
  assert.deepEqual(ctx.dados.jornadas[0].horario[0].almoco, { inicio: 750, fim: 810 });
  digitar('jornada-almoco-inicio-j1', '11:30');
  assert.deepEqual(ctx.dados.jornadas[0].horario[0].almoco, { inicio: 690, fim: 750 });
  digitar('jornada-almoco-fim-j1', '13:00');
  assert.deepEqual(ctx.dados.jornadas[0].horario[6].almoco, { inicio: 690, fim: 780 });
});

test('almoço fixo fora do turno: o erro continua depois de redesenhar, com texto próprio', () => {
  comCicloGravado();
  marcar('jornada-almoco-fixo-j1', true);
  digitar('jornada-entrada-j1', '13:00');
  assert.equal($('jornada-horario-j1-msg').textContent, 'O almoço precisa ficar entre a entrada e a saída');
  assert.deepEqual(ctx.dados.jornadas[0].horario[0].almoco, { inicio: 720, fim: 780 });
  montarDe(ctx);
  assert.equal($('jornada-horario-j1-msg').textContent, 'O almoço precisa ficar entre a entrada e a saída');
  assert.equal($('jornada-almoco-inicio-j1').getAttribute('aria-invalid'), 'true');
  digitar('jornada-entrada-j1', '08:00');
  digitar('jornada-almoco-fim-j1', '15:30');
  assert.equal($('jornada-horario-j1-msg').textContent, 'Almoço de mais de 2h não é aceito');
  digitar('jornada-almoco-fim-j1', '12:30');
  assert.equal($('jornada-horario-j1-msg').textContent, 'O almoço precisa ter pelo menos 1h');
});

test('almoço fixo inválido: erro no bloco, campo marcado e nada salvo', () => {
  comCicloGravado();
  marcar('jornada-almoco-fixo-j1', true);
  digitar('jornada-almoco-inicio-j1', '07:00');
  assert.match($('jornada-horario-j1-msg').textContent, /entre a entrada e a saída/);
  assert.equal($('jornada-almoco-inicio-j1').getAttribute('aria-invalid'), 'true');
  assert.equal(ctx.dados.jornadas[0].horario[0].almoco.inicio, 720);
  digitar('jornada-almoco-fim-j1', '12:30');
  assert.ok($('jornada-horario-j1-msg').textContent.length > 0);
  assert.equal(ctx.dados.jornadas[0].horario[0].almoco.fim, 780);
});

test('almoço fixo por dia: grava só no dia; a saída que o deixa fora mostra o erro e mantém o almoço', () => {
  comCicloGravado();
  marcar('jornada-mesmo-horario-j1', false);
  marcar('jornada-almoco-fixo-j1', true);
  digitar('jornada-almoco-inicio-j1-2', '13:00');
  const h = () => ctx.dados.jornadas[0].horario;
  assert.deepEqual([h()[2].almoco, h()[3].almoco], [{ inicio: 780, fim: 840 }, { inicio: 720, fim: 780 }]);
  digitar('jornada-saida-j1-2', '12:30');
  assert.equal(h()[2].fim, 750);
  assert.deepEqual(h()[2].almoco, { inicio: 780, fim: 840 });
  assert.match($('jornada-horario-j1-msg').textContent, /entre a entrada e a saída/);
  assert.equal($('jornada-almoco-inicio-j1-2').getAttribute('aria-invalid'), 'true');
});

const sabadoCurto = () => {
  comCicloGravado();
  marcar('jornada-mesmo-horario-j1', false);
  digitar('jornada-saida-j1-5', '12:00');
};

test('almoço fixo: dia curto fica sem almoço, os outros recebem o da loja e nada é bloqueado', () => {
  sabadoCurto();
  marcar('jornada-almoco-fixo-j1', true);
  const h = ctx.dados.jornadas[0].horario;
  assert.ok(h[0].almoco && h[4].almoco);
  assert.equal(h[5].almoco, null);
  assert.equal($('jornada-almoco-inicio-j1-5'), null);
  assert.ok($('jornada-almoco-inicio-j1-0'));
  assert.equal($('jornada-horario-j1-msg').textContent, '');
  assert.deepEqual(validarJornada(ctx.dados.jornadas[0], ctx.config).filter((e) => e.startsWith('almoco')), []);
});

test('almoço fixo por dia: edição válida em outro dia mantém o erro do dia inválido', () => {
  sabadoCurto();
  marcar('jornada-almoco-fixo-j1', true);
  digitar('jornada-saida-j1-0', '11:00'); // segunda: almoço fica fora, erro gravado
  assert.equal($('jornada-almoco-inicio-j1-0').getAttribute('aria-invalid'), 'true');
  digitar('jornada-almoco-inicio-j1-2', '12:30');
  assert.match($('jornada-horario-j1-msg').textContent, /entre a entrada e a saída/);
  assert.equal($('jornada-almoco-inicio-j1-0').getAttribute('aria-invalid'), 'true');
});

test('Salvar jornada recusa almoço gravado inválido e foca o campo', () => {
  sabadoCurto();
  marcar('jornada-almoco-fixo-j1', true);
  digitar('jornada-saida-j1-0', '11:00');
  for (const p of ['inicio', 'fim']) $(`jornada-almoco-${p}-j1-0`).removeAttribute('aria-invalid');
  $('campos-jornada-j1').hidden = false;
  $('salvar-jornada-j1').dispatch('click');
  assert.equal($('campos-jornada-j1').hidden, false);
  assert.ok(document.activeElement === $('jornada-almoco-inicio-j1-0'), document.activeElement?.id);
});

test('almoço fixo: digitar de volta o valor gravado limpa o erro', () => {
  comCicloGravado();
  marcar('jornada-almoco-fixo-j1', true);
  digitar('jornada-almoco-inicio-j1', '07:00');
  assert.equal($('jornada-almoco-inicio-j1').getAttribute('aria-invalid'), 'true');
  digitar('jornada-almoco-inicio-j1', '12:00');
  assert.equal($('jornada-almoco-inicio-j1').getAttribute('aria-invalid'), null);
  assert.equal($('jornada-horario-j1-msg').textContent, '');
});

test('horário gravado com almoço só em alguns dias abre sem erro', () => {
  comCicloGravado();
  ctx.dados.jornadas[0].horario[2].almoco = { inicio: 720, fim: 780 };
  ctx.dados.jornadas[0].horarioPorDia = true;
  assert.doesNotThrow(() => montarDe(ctx));
  assert.ok($('jornada-almoco-inicio-j1-2'));
  assert.equal($('jornada-almoco-inicio-j1-3'), null);
  ctx.dados.jornadas[0].horarioPorDia = false;
  assert.doesNotThrow(() => montarDe(ctx));
});

test('Duplicar e Excluir ficam na mesma linha e a ajuda vem depois', () => {
  const dup = $('duplicar-jornada-j1'), exc = $('excluir-jornada-j1'), ajuda = $('excluir-jornada-j1-ajuda');
  assert.equal(dup.parent, exc.parent);
  assert.ok(dup.parent.classes.includes('acoes'));
  assert.equal(ajuda.textContent, 'é a única jornada');
  const irmaos = dup.parent.parent.children;
  assert.ok(irmaos.indexOf(ajuda) > irmaos.indexOf(dup.parent));
  assert.equal(exc.getAttribute('aria-describedby'), 'excluir-jornada-j1-ajuda');
});

test('tipo 12x36: entrada, plantão e intervalo indenizado no lugar das horas', () => {
  ctx.dados.equipe[0].jornadas[0].rodizio = 2;
  montarDe(ctx);
  digitar('jornada-tipo-j1', '12x36');
  assert.deepEqual(ctx.dados.jornadas[0], { id: 'j1', nome: 'Jornada padrão', tipo: '12x36', entrada: 420, indenizado: false });
  assert.equal(ctx.dados.loja.inicioDoCiclo, '2026-12-14');
  montarDe(ctx);
  assert.equal($('jornada-horas-j1'), null);
  assert.equal($('jornada-folgas-j1'), null);
  assert.ok($('inicio-do-ciclo'));
  assert.match($('cabecalho-jornada-j1').textContent, /12x36 · plantão das 07:00 às 19:00 · 2 pessoas/);
  assert.equal($('jornada-tipo-j1').value, '12x36');

  digitar('jornada-plantao-entrada-j1', '08:00');
  assert.equal(ctx.dados.jornadas[0].entrada, 480);
  assert.ok($('jornada-plantao-j1').textContent.includes('08:00 às 20:00'));
  assert.match($('cabecalho-jornada-j1').textContent, /plantão das 08:00 às 20:00/);

  ctx.config = CONFIG;   // noturno desligado: o plantão não pode tocar a noite
  digitar('jornada-plantao-entrada-j1', '19:00');
  assert.equal(ctx.dados.jornadas[0].entrada, 480);
  assert.equal($('jornada-plantao-entrada-j1').value, '08:00');
  assert.equal($('jornada-plantao-entrada-j1-erro').textContent, CONFIG.textos.noturnoEmBreve);

  marcar('jornada-indenizado-j1', true);
  assert.equal(ctx.dados.jornadas[0].indenizado, true);
  assert.match($('avisos-jornada-j1').textContent, /Plantão de 12h de relógio, dia sim, dia não, nos rodízios A e B/);
  assert.match($('avisos-jornada-j1').textContent, /plantão fora do horário da loja/);

  const turnos = gerarEscala(ctx.dados).filter((t) => t.pessoaId === 'p1');
  assert.deepEqual(turnos.map((t) => t.dia), Array.from({ length: 14 }, (_, i) => i * 2).filter((d) => d % 7 !== 6));

  digitar('jornada-tipo-j1', '5x2');
  assert.deepEqual(ctx.dados.jornadas[0], { id: 'j1', nome: 'Jornada padrão', tipo: '5x2', semanalH: 40, ciclo: null, horario: null, horarioPorDia: false });
  montarDe(ctx);
  assert.ok($('jornada-horas-j1'));
  assert.equal($('jornada-plantao-j1'), null);
});

test('trocar para 12x36 com ciclo e horário pergunta antes; cancelar não muda nada', async () => {
  comCicloGravado([[0, 6]]);
  digitar('jornada-tipo-j1', '12x36');
  const t = document.body.querySelector('dialog.confirmacao').textContent;
  assert.match(t, /Trocar para 12x36\?/);
  assert.match(t, /O ciclo de folgas e o horário fixo desta jornada se perdem\. Não dá para desfazer\./);
  await responder('button');
  assert.equal(ctx.dados.jornadas[0].tipo, '5x2');
  assert.deepEqual(ctx.dados.jornadas[0].ciclo, [[0, 6]]);
  assert.equal($('jornada-tipo-j1').value, '5x2');
  digitar('jornada-tipo-j1', '12x36');
  await responder('button.destrutivo');
  assert.deepEqual(ctx.dados.jornadas[0], { id: 'j1', nome: 'Jornada padrão', tipo: '12x36', entrada: 420, indenizado: false });
});

test('12x36 avisa do dia em que a loja fecha', () => {
  ctx.dados.jornadas[0] = { id: 'j1', nome: 'Plantão', tipo: '12x36', entrada: 420, indenizado: false };
  ctx.dados.loja.inicioDoCiclo = '2026-12-14';
  montarDe(ctx);
  assert.match($('avisos-jornada-j1').textContent, /nesse dia não há plantão/);
});

test('horário por dia: o "loja: ..." do dia descreve a entrada e a saída, com ou sem erro', () => {
  ctx.config = CONFIG;
  comCicloGravado();
  marcar('jornada-mesmo-horario-j1', false);
  for (let d = 0; d < 7; d++) {
    const ajuda = `jornada-loja-j1-${d}`;
    assert.equal($(ajuda).textContent, textoDoDiaDaLoja(ctx.dados.loja, d));
    for (const campo of ['entrada', 'saida']) assert.equal($(`jornada-${campo}-j1-${d}`).getAttribute('aria-describedby'), ajuda);
  }
  digitar('jornada-entrada-j1-0', '03:00');
  assert.equal($('jornada-entrada-j1-0').getAttribute('aria-describedby'), 'jornada-horario-j1-msg jornada-loja-j1-0');
  digitar('jornada-entrada-j1-0', '09:00');
  assert.equal($('jornada-entrada-j1-0').getAttribute('aria-describedby'), 'jornada-loja-j1-0');
  assert.equal($('jornada-entrada-j1-0').getAttribute('aria-invalid'), null);
});

test('Duplicar e Excluir lado a lado no celular: a regra é só da jornada', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../site/css/telas.css', import.meta.url), 'utf8');
  assert.match(css, /\.jornada \.acoes \{[^}]*flex-direction: row;[^}]*flex-wrap: wrap;/);
  assert.match(css, /\.jornada \.acoes > \* \{ width: auto; \}/);
  assert.match(css, /^\.acoes \{ display: flex; flex-direction: column;/m);
});

test('horário da loja vem antes da folga fixa aos domingos, fora do bloco do horário fixo', () => {
  comCicloGravado();
  assert.equal($('jornada-horario-loja-j1').compareDocumentPosition($('jornada-domingo-j1')), 4);
  assert.equal($('jornada-horario-loja-j1').closest('.horario-fixo'), null);
});

test('Duplicar abre a cópia com foco no nome e fecha a original', () => {
  ctx.mudar = (fn) => { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; montarDe(ctx); return true; };
  clicar('cabecalho-jornada-j1');
  clicar('duplicar-jornada-j1');
  assert.equal($('cabecalho-jornada-j2').getAttribute('aria-expanded'), 'true');
  assert.equal($('campos-jornada-j2').hidden, false);
  assert.equal(document.activeElement, $('jornada-nome-j2'));
  assert.equal($('cabecalho-jornada-j1').getAttribute('aria-expanded'), 'false');
});

test('Salvar jornada fecha, devolve o foco ao Editar e anuncia; com campo inválido, foca nele', () => {
  clicar('cabecalho-jornada-j1');
  const botao = $('salvar-jornada-j1');
  assert.ok($('campos-jornada-j1').contains(botao));
  $('jornada-horas-j1').setAttribute('aria-invalid', 'true');
  botao.dispatch('click');
  assert.equal(document.activeElement, $('jornada-horas-j1'));
  assert.equal($('campos-jornada-j1').hidden, false);
  $('jornada-horas-j1').removeAttribute('aria-invalid');
  botao.dispatch('click');
  assert.equal($('campos-jornada-j1').hidden, true);
  assert.equal(document.activeElement, $('cabecalho-jornada-j1'));
  assert.ok(document.body.querySelectorAll('[role="status"]').some((n) => n.textContent === 'Jornada salva'));
});

test('Início do ciclo fica na largura da coluna do passo', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../site/css/telas.css', import.meta.url), 'utf8');
  assert.match(css, /#tela > \.campo \{ max-width: var\(--largura-leitura-max\); \}/);
});
