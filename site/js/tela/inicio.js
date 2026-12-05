// Tela de início e a tela das três saídas, para quando os dados guardados não puderam ser lidos.
import { CONFIG } from '../config.js';
import { avisosFixos, limparAvisos } from './avisos.js';
import { decidirEntrada, montarEntrada, passoAPasso } from './acesso.js';
import { apagarTudo, baixarConteudo, pedirCopia, salvarCopia } from './copia.js';
import { el, trocarTela } from './dom.js';

const botao = (id, rotulo, aoTocar, classe = 'botao-secundario') =>
  el('button', { id, type: 'button', class: classe, click: aoTocar }, rotulo);

// Fora do atalho do iPhone, ou em navegador embutido, "Abrir cópia" mostra o que fazer em vez de abrir o seletor.
function abrirCopia(ctx) {
  const d = decidirEntrada({ aparelho: ctx.aparelho, liberado: true });
  if (d === 'entrar') pedirCopia(ctx);
  else { limparAvisos(); trocarTela(...avisosFixos(ctx, ''), ...montarEntrada(ctx, d, () => {})); }
}

const botaoAbrirCopia = (ctx) => botao('abrir-copia', 'Abrir cópia', () => abrirCopia(ctx));

function parteDaCopia(ctx) {
  if (ctx.guardado || ctx.naoGravado) return [ // naoGravado: os dados só existem na memória, a cópia é o que os salva
    el('h2', {}, 'Seus dados neste aparelho'),
    el('div', { class: 'acoes' },
      botao('salvar-copia', 'Salvar cópia', () => salvarCopia(ctx)),
      botaoAbrirCopia(ctx),
      botao('apagar-tudo', 'Apagar tudo', () => apagarTudo(ctx), 'botao-secundario destrutivo')),
  ];
  if (decidirEntrada({ aparelho: ctx.aparelho, liberado: true }) === 'passo-a-passo') return [
    el('h2', {}, 'No iPhone, adicione à Tela de Início'),
    el('p', {}, 'A escala da equipe fica guardada só no atalho da Tela de Início.'),
    passoAPasso(ctx.aparelho),
  ];
  return [el('section', { class: 'destaque' },
    el('h2', {}, 'Já tem uma cópia salva?'),
    el('p', {}, 'Se você já montou a escala em outro aparelho, ou se os dados sumiram daqui, abra a cópia que você salvou.'),
    botaoAbrirCopia(ctx))];
}

export function montar(ctx) {
  const liberado = ctx.armazenamento.liberado();
  return [
    el('h1', {}, 'Gerador de Escalas 5x2'),
    el('p', { class: 'lei' }, CONFIG.textos.lei),
    el('div', { class: 'acoes' },
      botao('simular', 'Simular rápido', () => ctx.ir('#/simular'), liberado ? 'botao-secundario' : 'botao-primario'),
      botao('montar', 'Montar a escala da equipe', () => ctx.ir('#/loja'), liberado ? 'botao-primario' : 'botao-secundario')),
    ...parteDaCopia(ctx),
    // a simulação digitada também fica no aparelho: "Apagar tudo" apaga ela
    !(ctx.guardado || ctx.naoGravado) && ctx.armazenamento.lerSimulacao() !== null
      && el('div', { class: 'acoes' }, botao('apagar-tudo', 'Apagar tudo', () => apagarTudo(ctx), 'botao-secundario destrutivo')),
  ].filter(Boolean);
}

export function montarIlegivel(ctx) {
  if (ctx.formatoNovo) return [ // guardado por uma versão mais nova: nada a apagar nem substituir, só abrir a versão certa
    el('h1', {}, 'Estes dados foram guardados por uma versão mais nova da ferramenta'),
    el('p', {}, 'Nada foi apagado nem alterado. Feche a ferramenta e abra de novo para usar a versão mais nova.'),
    el('div', { class: 'acoes' }, botao('baixar-conteudo', 'Baixar o conteúdo como está', () => baixarConteudo(ctx))),
  ];
  return [
    el('h1', {}, 'Os dados deste aparelho não puderam ser lidos'),
    el('p', {}, 'Nada foi apagado nem alterado. Escolha o que fazer:'),
    el('div', { class: 'acoes' },
      botao('baixar-conteudo', 'Baixar o conteúdo como está', () => baixarConteudo(ctx)),
      botaoAbrirCopia(ctx),
      botao('apagar-tudo', 'Apagar tudo e recomeçar', () => apagarTudo(ctx), 'botao-secundario destrutivo')),
  ];
}
