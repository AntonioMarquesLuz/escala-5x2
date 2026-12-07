// Passo 1 do modo completo: a loja. Cada mudança é gravada na hora; nada se move enquanto a pessoa digita.
import { almocosIguais } from '../dados/formato.js';
import { lojaVazia } from '../dados/loja.js';
import { levarParaALoja, simulacaoDe } from '../dados/simulacao.js';
import { LONGOS } from '../motor/calendario.js';
import { confirmar, el, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, marcar, montarFechaAlmoco, montarHorario } from './horario.js';

const REVEZAMENTOS = [[60, '1 hora'], [90, '1 hora e 30 minutos'], [120, '2 horas']];
// "Mesmo almoço todos os dias": o do primeiro dia aberto vale para os 7.
const almocoBase = (loja) => loja.almocos[Math.max(0, loja.dias.findIndex((d) => d.aberto))];
const SEM_DIA_ABERTO = 'A loja precisa abrir em pelo menos um dia: toque num tipo de negócio ou desmarque “Fechado”.';

// Quem vem da simulação já traz o horário digitado lá; a loja vazia o recebe uma vez.
let trazendo = false; // uma gravação recusada redesenha a tela e chamaria montar de novo, sem fim
function trazerDaSimulacao(ctx) {
  if (trazendo || !lojaVazia(ctx.dados.loja)) return;
  const sim = ctx.simulacao ?? simulacaoDe(ctx.armazenamento.lerSimulacao(), ctx.config);
  const novo = levarParaALoja(ctx.dados, sim, ctx.config);
  if (lojaVazia(novo.loja)) return;
  trazendo = true;
  try { ctx.mudar((d) => { d.loja = novo.loja; }, { redesenhar: false }); } finally { trazendo = false; }
}

export function montar(ctx) {
  trazerDaSimulacao(ctx);
  const loja = ctx.dados.loja;
  const gravar = (fn) => ctx.mudar(fn, { redesenhar: false });
  const igualASegunda = loja.dias.slice(1, 5).every((d) => JSON.stringify(d) === JSON.stringify(loja.dias[0]));

  const nome = el('input', {
    id: 'loja-nome', type: 'text', autocomplete: 'off', maxlength: 60, value: loja.nome,
    change: () => { gravar((d) => { d.loja.nome = nome.value; }); nome.value = ctx.dados.loja.nome; },
  });

  const mensagem = el('p', { id: 'loja-msg', class: 'ajuda', role: 'status' }, lojaVazia(loja) ? SEM_DIA_ABERTO : '');

  // Duração do almoço em revezamento: `sufixo` separa os ids quando há um por dia.
  const duracao = (sufixo, atual, semFechar, aoMudar) => {
    const select = el('select', { id: `almoco-revezamento${sufixo}`, change: () => aoMudar(Number(select.value)) },
      REVEZAMENTOS.map(([min, texto]) => el('option', { value: min, selected: min === atual }, texto)));
    const c = campo(`almoco-revezamento${sufixo}`, 'Duração do almoço em revezamento', select, 'campo',
      el('p', { class: 'ajuda' }, 'cada pessoa almoça num horário, e a loja segue aberta'));
    c.id = `campo-revezamento${sufixo}`;
    c.hidden = !semFechar;
    return c;
  };
  const abertos = (l) => l.dias.flatMap((d, i) => (d.aberto ? [i] : []));
  const almocosDiferem = (l) => abertos(l).some((i) => JSON.stringify(l.almocos[i]) !== JSON.stringify(almocoBase(l)));

  const blocoAlmoco = el('div', { id: 'bloco-almoco' });
  function desenharAlmoco() {
    const l = ctx.dados.loja;
    const mesmo = marcar('mesmo-almoco', 'Mesmo almoço todos os dias', !l.almocoPorDia, async (liga) => {
      if (liga && almocosDiferem(ctx.dados.loja) && !await confirmar({
        titulo: 'Usar o almoço do primeiro dia aberto em todos os dias?',
        texto: 'Todos os dias passam a ter o almoço do primeiro dia aberto. O que foi ajustado nos outros dias se perde. Não dá para desfazer.',
        acao: 'Usar o mesmo almoço', destrutiva: true,
      })) { blocoAlmoco.querySelector('[id="mesmo-almoco"]').checked = false; return; }
      gravar((d) => {
        d.loja.almocoPorDia = !liga;
        if (liga) { const b = almocoBase(d.loja); d.loja.almocos = almocosIguais(b.fechaAlmoco, b.almocoRevezamento); }
      });
      desenharAlmoco();
      blocoAlmoco.querySelector('[id="mesmo-almoco"]').focus({ preventScroll: true });
    });
    if (!l.almocoPorDia) {
      const base = almocoBase(l);
      const rev = duracao('', base.almocoRevezamento, base.fechaAlmoco === null, (min) => {
        gravar((d) => { d.loja.almocos = almocosIguais(almocoBase(d.loja).fechaAlmoco, min); });
      });
      blocoAlmoco.replaceChildren(mesmo,
        montarFechaAlmoco({
          fechaAlmoco: base.fechaAlmoco, config: ctx.config,
          aoMudar: (fechaAlmoco) => {
            gravar((d) => { d.loja.almocos = almocosIguais(fechaAlmoco, almocoBase(d.loja).almocoRevezamento); });
            rev.hidden = fechaAlmoco !== null;
          },
        }), rev);
      return;
    }
    blocoAlmoco.replaceChildren(mesmo, ...abertos(l).map((i) => {
      const sufixo = `-${i}`, { fechaAlmoco, almocoRevezamento } = l.almocos[i];
      const rev = duracao(sufixo, almocoRevezamento, fechaAlmoco === null, (min) => {
        gravar((d) => { d.loja.almocos[i].almocoRevezamento = min; });
      });
      // "Almoço de segunda": sem isso, a lista do almoço parece a lista de horários que vem logo abaixo.
      return el('fieldset', { class: 'dia-horario' }, el('legend', {}, `Almoço de ${LONGOS[i].toLowerCase()}`),
        montarFechaAlmoco({
          fechaAlmoco, config: ctx.config, sufixo,
          aoMudar: (fa) => { gravar((d) => { d.loja.almocos[i].fechaAlmoco = fa; }); rev.hidden = fa !== null; },
        }), rev);
    }));
  }
  desenharAlmoco();
  let diasAbertos = abertos(loja).join();

  return [
    indicadorDePassos(ctx, '#/loja'),
    el('h1', {}, 'Loja'),
    el('p', {}, 'Informe os dias e os horários da loja e quantas pessoas precisam estar trabalhando ao mesmo tempo.'),
    el('form', { id: 'loja', submit: (e) => e.preventDefault() },
      campo('loja-nome', 'Nome da loja (opcional)', nome, 'campo', el('p', { class: 'ajuda' }, 'aparece na folha impressa')),
      montarHorario({
        dias: loja.dias, horarioPorDia: loja.horarioPorDia || !igualASegunda, comPicos: true, comPessoasPorDia: true, config: ctx.config,
        aoMudar: (dias, horarioPorDia) => {
          gravar((d) => { d.loja.dias = dias; d.loja.horarioPorDia = horarioPorDia; });
          mensagem.textContent = lojaVazia(ctx.dados.loja) ? SEM_DIA_ABERTO : '';
          const agora = abertos(ctx.dados.loja).join();
          if (agora !== diasAbertos && ctx.dados.loja.almocoPorDia) desenharAlmoco();
          diasAbertos = agora;
        },
        antesDosDias: blocoAlmoco,
      }),
      mensagem),
    el('div', { class: 'acoes' },
      el('button', { id: 'continuar', type: 'button', class: 'botao-primario', click: () => ctx.ir('#/jornadas') }, 'Continuar para as jornadas')),
    voltarAoInicio(ctx),
  ];
}
