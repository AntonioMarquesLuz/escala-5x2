// Passo 1 do modo completo: a loja. Cada mudança é gravada na hora; nada se move enquanto a pessoa digita.
import { lojaVazia } from '../dados/loja.js';
import { levarParaALoja, simulacaoDe } from '../dados/simulacao.js';
import { el, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, diasDiferemDaSegunda, montarHorario } from './horario.js';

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

  const nome = el('input', {
    id: 'loja-nome', type: 'text', autocomplete: 'off', maxlength: 60, value: loja.nome,
    change: () => { gravar((d) => { d.loja.nome = nome.value; }); nome.value = ctx.dados.loja.nome; },
  });

  const mensagem = el('p', { id: 'loja-msg', class: 'ajuda', role: 'status' }, lojaVazia(loja) ? SEM_DIA_ABERTO : '');

  const abertos = (l) => l.dias.flatMap((d, i) => (d.aberto ? [i] : []));
  // Algum dia aberto com almoço diferente do primeiro dia aberto.
  const almocoPorDia = (l) => { const [primeiro, ...resto] = abertos(l); return resto.some((i) => JSON.stringify(l.almocos[i]) !== JSON.stringify(l.almocos[primeiro])); };

  return [
    indicadorDePassos(ctx, '#/loja'),
    el('h1', {}, 'Loja'),
    el('p', {}, 'Informe os dias e os horários da loja e quantas pessoas precisam estar trabalhando ao mesmo tempo.'),
    el('form', { id: 'loja', submit: (e) => e.preventDefault() },
      campo('loja-nome', 'Nome da loja (opcional)', nome, 'campo', el('p', { class: 'ajuda' }, 'aparece na folha impressa')),
      montarHorario({
        dias: loja.dias, almocos: loja.almocos, comPicos: true, comPessoasPorDia: true, config: ctx.config,
        horarioPorDia: loja.horarioPorDia || diasDiferemDaSegunda(loja.dias, loja.almocos),
        aoMudar: (dias, horarioPorDia, almocos) => {
          gravar((d) => { d.loja.dias = dias; d.loja.horarioPorDia = horarioPorDia; d.loja.almocos = almocos; d.loja.almocoPorDia = almocoPorDia(d.loja); });
          mensagem.textContent = lojaVazia(ctx.dados.loja) ? SEM_DIA_ABERTO : '';
        },
      }),
      mensagem),
    el('div', { class: 'acoes' },
      el('button', { id: 'continuar', type: 'button', class: 'botao-primario', click: () => ctx.ir('#/jornadas') }, 'Continuar para as jornadas')),
    voltarAoInicio(ctx),
  ];
}
