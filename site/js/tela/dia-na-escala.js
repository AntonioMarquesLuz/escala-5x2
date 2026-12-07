// O dia de uma pessoa na Escala: um <dialog> só para ver a entrada, o almoço e a saída (ou a folga). Não grava nada.
import { montarSemana, ROTULOS } from '../motor/apresentacao.js';
import { el } from './dom.js';

export function abrirDia(ctx, pessoaId, dia) {
  const { loja, equipe, opcoes, jornadas, escala } = ctx.dados;
  const d = montarSemana({ loja, equipe, opcoes, jornadas }, escala.turnos, Math.floor(dia / 7), ctx.config).dias[dia % 7];
  const l = d.linhas.find((x) => x.pessoaId === pessoaId);
  const linhas = l.tipo === 'trabalho' && l.horario
    ? [`Entrada ${l.horario.split('–')[0]}`, l.almoco ? `Almoço ${l.almoco.replace(/^almoço /, '')}` : 'Sem almoço', `Saída ${l.horario.split('–')[1]}`, l.conta]
    : [ROTULOS[l.tipo] ?? 'Trabalho'];

  const dialogo = el('dialog', { id: 'dia', class: 'confirmacao', 'aria-labelledby': 'dia-titulo' },
    el('h2', { id: 'dia-titulo' }, `${l.nome || 'Pessoa sem nome'} · ${d.longo}, ${d.data}`),
    linhas.filter(Boolean).map((t) => el('p', {}, t)),
    el('div', { class: 'acoes' },
      el('button', { id: 'dia-fechar', type: 'button', class: 'botao-primario', click: () => dialogo.close() }, 'Fechar')));
  // Esc também fecha (o próprio <dialog> faz isso)
  dialogo.addEventListener('close', () => {
    dialogo.remove();
    // a célula da tabela ou a linha do cartão, a que estiver à vista
    const botoes = [`celula-${pessoaId}-${dia}`, `toque-${pessoaId}-${dia}`].map((x) => document.getElementById(x)).filter(Boolean);
    (botoes.find((b) => b.getClientRects().length > 0) ?? botoes[0])?.focus({ preventScroll: true });
  });
  document.body.append(dialogo);
  dialogo.showModal();
}
