// Simular rápido: horário da loja e tamanho da equipe, e na hora o veredito e uma escala de exemplo.
import { segundaPadrao } from '../motor/calendario.js';
import { simulacaoDe, simular, validarSimulacao } from '../dados/simulacao.js';
import { alerta } from './avisos.js';
import { el, voltarAoInicio } from './dom.js';
import { campoNumero, lerInteiro, marcarErro, montarFechaAlmoco, montarHorario, textoDoNumero } from './horario.js';
import { contaDaSemana } from '../motor/veredito.js';
import { textoDoErro } from './mensagens.js';
import { montarVista } from './vista-escala.js';

// O último resultado do gerador: trocar de dia ou de semana redesenha a tela sem gerar de novo.
let ultimo = { chave: null, resultado: null };

const ajuda = (texto) => el('p', { class: 'ajuda' }, texto);

function nosDoResultado(ctx) {
  const erros = validarSimulacao(ctx.simulacao, ctx.config);
  if (erros.includes('nenhum-dia-aberto')) {
    return { veredito: [], exemplo: [ajuda('Escolha um tipo de negócio ou marque os dias em que a loja abre: o resultado aparece aqui.')] };
  }
  if (erros.length > 0) return { veredito: [], exemplo: [ajuda('Corrija os campos marcados para ver o resultado.')] };
  const chave = JSON.stringify([ctx.simulacao, segundaPadrao(ctx.hoje())]);
  if (chave !== ultimo.chave) ultimo = { chave, resultado: simular(ctx.simulacao, ctx.hoje(), ctx.config) };
  const { entradas, turnos, faltaMinPorSemana, pedidoMinPorSemana, cobertoMinPorSemana, frase } = ultimo.resultado;
  return {
    veredito: [
      alerta(frase, faltaMinPorSemana <= 0 ? 'sucesso' : 'aviso'),
      faltaMinPorSemana > 0 && el('p', {}, contaDaSemana({ pedidoMin: pedidoMinPorSemana, cobertoMin: cobertoMinPorSemana, faltaMin: faltaMinPorSemana }, ctx.simulacao.equipe)),
    ].filter(Boolean),
    exemplo: [
      ajuda(ctx.config.textos.domingoNaSimulacao),
      el('p', {}, 'Escala de exemplo, com “Pessoa 1”, “Pessoa 2”… no lugar dos nomes.'),
      ...montarVista(ctx, entradas, turnos, { notaDoFeriado: true, faltaNumaLinha: true }),
    ],
  };
}

export function montar(ctx) {
  ctx.simulacao ??= simulacaoDe(ctx.armazenamento.lerSimulacao(), ctx.config);
  const equipeMax = ctx.config.limites.equipeMax;
  const veredito = el('div', { id: 'veredito', role: 'status' });
  const exemplo = el('div', { id: 'exemplo' });

  // Só os filhos de #veredito e #exemplo mudam: a região que anuncia fica na página
  const mostrarResultado = () => {
    const nos = nosDoResultado(ctx);
    const id = exemplo.contains(document.activeElement) ? document.activeElement.id : '';
    veredito.replaceChildren(...nos.veredito);
    exemplo.replaceChildren(...nos.exemplo);
    if (id) exemplo.querySelector(`[id="${id}"]`)?.focus({ preventScroll: true });
  };
  // O redesenho espera o foco assentar: trocar o #exemplo no meio do Tab ou do toque faria o foco se perder
  let espera = null;
  const quandoSoltar = () => {
    if (!exemplo.isConnected) return; // a tela já é outra
    if (exemplo.matches(':active')) espera = setTimeout(quandoSoltar, 50); // botão ainda apertado: trocá-lo agora perderia o clique
    else mostrarResultado();
  };
  const guardar = (mudanca) => {
    ctx.simulacao = { ...ctx.simulacao, ...mudanca };
    ctx.armazenamento.gravarSimulacao(ctx.simulacao);
    clearTimeout(espera);
    espera = setTimeout(quandoSoltar, 0);
  };

  const erroPessoas = el('p', { id: 'sim-pessoas-erro', class: 'erro', role: 'alert' });
  const erroEquipe = el('p', { id: 'sim-equipe-erro', class: 'erro', role: 'alert' });
  const pessoas = campoNumero({
    id: 'sim-pessoas', rotulo: 'Quantas pessoas precisam estar na loja ao mesmo tempo', valor: ctx.simulacao.pessoas, max: equipeMax,
    aoMudar: (input) => {
      const n = lerInteiro(input.value, equipeMax);
      if (n === null) { input.value = ctx.simulacao.pessoas; erroPessoas.textContent = textoDoNumero(equipeMax); return; }
      erroPessoas.textContent = '';
      guardar({ pessoas: n });
    },
  }, ajuda('em cada hora em que a loja está aberta. Exemplo: 1 vendedor, 1 no balcão e 1 no administrativo são 3'), erroPessoas);

  // Acima do limite a equipe é guardada, mas o campo fica marcado e não há resultado
  const marcarEquipe = (input, n) => {
    const acima = n > equipeMax;
    erroEquipe.textContent = acima ? textoDoErro('equipe-acima-do-limite', ctx.config) : '';
    marcarErro(input, acima, 'sim-equipe-erro');
  };
  const equipe = campoNumero({
    id: 'sim-equipe', rotulo: 'Quantas pessoas tem a equipe hoje', valor: ctx.simulacao.equipe,
    aoMudar: (input) => {
      const n = lerInteiro(input.value);
      if (n === null) { input.value = ctx.simulacao.equipe; erroEquipe.textContent = textoDoNumero(equipeMax); return; }
      marcarEquipe(input, n);
      guardar({ equipe: n });
    },
  }, erroEquipe);
  marcarEquipe(equipe.querySelector('input'), ctx.simulacao.equipe);

  mostrarResultado();
  return [
    el('h1', {}, 'Simular rápido'),
    el('p', {}, 'Informe o horário da loja e o tamanho da equipe. O resultado aparece logo abaixo e muda a cada ajuste.'),
    el('form', { id: 'simulacao', submit: (e) => e.preventDefault() },
      montarHorario({
        dias: ctx.simulacao.dias, horarioPorDia: ctx.simulacao.horarioPorDia, comPicos: false, comPessoasPorDia: false, config: ctx.config,
        aoMudar: (dias, horarioPorDia) => guardar({ dias, horarioPorDia }),
        antesDosDias: montarFechaAlmoco({ fechaAlmoco: ctx.simulacao.fechaAlmoco, config: ctx.config, aoMudar: (fechaAlmoco) => guardar({ fechaAlmoco }) }),
      }),
      equipe, pessoas),
    el('section', { id: 'resultado' }, el('h2', {}, 'Resultado'), veredito, exemplo),
    el('section', { class: 'destaque' },
      el('h2', {}, 'Monte a escala com a sua equipe'),
      el('p', {}, 'Com o nome, a carga horária e as folgas de cada pessoa, a ferramenta monta a escala de verdade, para imprimir e mandar para a equipe.'),
      el('button', { id: 'montar', type: 'button', class: 'botao-primario', click: () => ctx.ir('#/loja') }, 'Montar a escala da equipe')),
    voltarAoInicio(ctx),
  ];
}
