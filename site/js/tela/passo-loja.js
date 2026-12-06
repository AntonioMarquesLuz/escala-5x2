// Passo 1 do modo completo: a loja. Cada mudança é gravada na hora; nada se move enquanto a pessoa digita.
import { lojaVazia } from '../dados/loja.js';
import { levarParaALoja, simulacaoDe } from '../dados/simulacao.js';
import { el, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, montarFechaAlmoco, montarHorario } from './horario.js';

const REVEZAMENTOS = [[60, '1 hora'], [90, '1 hora e 30 minutos'], [120, '2 horas']];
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

  const revezamento = el('select', {
    id: 'almoco-revezamento',
    change: () => { gravar((d) => { d.loja.almocoRevezamento = Number(revezamento.value); }); revezamento.value = String(ctx.dados.loja.almocoRevezamento); },
  }, REVEZAMENTOS.map(([min, texto]) => el('option', { value: min, selected: min === loja.almocoRevezamento }, texto)));
  const campoRevezamento = campo('almoco-revezamento', 'Duração do almoço em revezamento', revezamento, 'campo',
    el('p', { class: 'ajuda' }, 'cada pessoa almoça num horário, e a loja segue aberta'));
  campoRevezamento.id = 'campo-revezamento';
  campoRevezamento.hidden = loja.fechaAlmoco !== null;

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
        },
        antesDosDias: [
          montarFechaAlmoco({
            fechaAlmoco: loja.fechaAlmoco, config: ctx.config,
            aoMudar: (fechaAlmoco) => {
              gravar((d) => { d.loja.fechaAlmoco = fechaAlmoco; });
              campoRevezamento.hidden = ctx.dados.loja.fechaAlmoco !== null;
            },
          }),
          campoRevezamento,
        ],
      }),
      mensagem),
    el('div', { class: 'acoes' },
      el('button', { id: 'continuar', type: 'button', class: 'botao-primario', click: () => ctx.ir('#/equipe') }, 'Continuar para a equipe')),
    voltarAoInicio(ctx),
  ];
}
