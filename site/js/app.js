import { VERSAO } from './versao.js';
import { CONFIG, linkDaConsultoria } from './config.js';
import { iniciarAtualizacao } from './atualizacao.js';
import { aparelhoAtual } from './aparelho.js';
import { criarArmazenamento } from './dados/armazenamento.js';
import { dadosVazios, validarDados } from './dados/formato.js';
import { prepararImagem } from './saidas/imagem-escala.js';
import { DO_MODO_COMPLETO, ROTAS, lugarInicial } from './tela/rotas.js';
import { redesenharTela, trocarTela, focarTitulo, el, voltarAoInicio } from './tela/dom.js';
import { avisosFixos, limparAvisos, mostrarAviso } from './tela/avisos.js';
import { decidirEntrada, montarEntrada } from './tela/acesso.js';
import * as inicio from './tela/inicio.js';
import * as simular from './tela/simular.js';
import * as passoLoja from './tela/passo-loja.js';
import * as passoEquipe from './tela/passo-equipe.js';
import * as testeImpressao from './tela/teste-impressao.js'; // temporário; sai na Tarefa 20

// Armazenamento: se o navegador recusar o localStorage, a ferramenta segue só em memória.
function abrirArmazenamento() {
  try {
    const guardado = globalThis.localStorage;
    guardado.getItem('escala5x2:dados');
    return { storage: guardado, soMemoria: false };
  } catch {
    const mapa = new Map();
    return {
      storage: {
        getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
        setItem: (k, v) => { mapa.set(k, String(v)); },
        removeItem: (k) => { mapa.delete(k); },
      },
      soMemoria: true,
    };
  }
}

const { storage, soMemoria } = abrirArmazenamento();
const armazenamento = criarArmazenamento(storage);

const ctx = {
  config: CONFIG, aparelho: aparelhoAtual(), hoje: () => new Date(), armazenamento, soMemoria,
  dados: dadosVazios(), guardado: false, ilegivel: null, tela: { semana: 0, dia: 0 }, simulacao: null,
  avisar: mostrarAviso, mudar, ir, recarregar,
  redesenhar: () => { guardarLugar(); desenhar(false); },
};

let pediuPersistencia = false;
function pedirPersistencia() {
  if (pediuPersistencia || soMemoria) return;
  pediuPersistencia = true;
  try { Promise.resolve(navigator.storage?.persist?.()).catch(() => {}); } catch { /* sem resposta: segue */ }
}

// Lê de novo o que está guardado e atualiza o contexto.
function lerGuardado() {
  const r = armazenamento.ler();
  ctx.guardado = r.estado === 'ok';
  ctx.dados = r.estado === 'ok' ? r.dados : dadosVazios();
  ctx.ilegivel = r.estado === 'ilegivel' ? r.bruto : null;
  if (ctx.guardado) pedirPersistencia();
}

function recarregar() {
  lerGuardado();
  desenhar(false);
}

function mudar(fn, { redesenhar = true } = {}) {
  const copia = structuredClone(ctx.dados);
  fn(copia);
  const r = armazenamento.gravar(copia);
  if (!r.ok && ['ilegivel', 'mudou-em-outra-janela'].includes(r.motivo)) {
    recarregar();
    if (r.motivo === 'mudou-em-outra-janela') mostrarAviso('os dados mudaram em outra janela; confira e repita a alteração', 'aviso');
    return false;
  }
  if (r.ok) lerGuardado();
  else if (r.motivo === 'sem-espaco') {
    ctx.dados = validarDados(copia).dados ?? copia; // fica só na memória desta janela
    mostrarAviso('este aparelho não deixou salvar; salve uma cópia agora', 'aviso');
  } else mostrarAviso('esta alteração não pôde ser guardada; os dados anteriores continuam', 'erro');
  const guardou = r.ok || r.motivo === 'sem-espaco';
  if (redesenhar || !guardou) ctx.redesenhar();
  return guardou;
}

// Telas ainda não feitas: cada tarefa seguinte troca uma linha desta tabela.
const emConstrucao = (titulo) => (c) => [el('h1', {}, titulo), el('p', {}, 'Em construção.'), voltarAoInicio(c)];
const TELAS = {
  '#/': inicio.montar,
  '#/simular': simular.montar,
  '#/loja': passoLoja.montar,
  '#/equipe': passoEquipe.montar,
  '#/escala': emConstrucao('Escala'),
  '#/teste-impressao': testeImpressao.montar,
};

const rotaAtual = () => (ROTAS.includes(location.hash) ? location.hash : '#/');

function guardarLugar() {
  if (ctx.ilegivel === null) armazenamento.gravarTela({ rota: rotaAtual(), semana: ctx.tela.semana, dia: ctx.tela.dia });
}

function nosDaRota(rota) {
  if (ctx.ilegivel !== null) return [...avisosFixos(ctx, ''), ...inicio.montarIlegivel(ctx)];
  if (DO_MODO_COMPLETO.includes(rota)) {
    const decisao = decidirEntrada({ aparelho: ctx.aparelho, liberado: armazenamento.liberado() });
    if (decisao !== 'entrar') return [...avisosFixos(ctx, ''), ...montarEntrada(ctx, decisao, () => desenhar(true))];
  }
  return [...avisosFixos(ctx, rota), ...TELAS[rota](ctx)];
}

// navegando: limpa o aviso passageiro, guarda o lugar e leva o foco ao título; senão só redesenha no lugar
function desenhar(navegando) {
  const rota = rotaAtual();
  if (!navegando) { redesenharTela(...nosDaRota(rota)); return; }
  limparAvisos();
  guardarLugar();
  trocarTela(...nosDaRota(rota));
}

function ir(rota) {
  if (location.hash !== rota) history.pushState(null, '', rota);
  desenhar(true);
}

// Partida
document.getElementById('versao').textContent = VERSAO;

// o link de pular não pode mexer no endereço: o hash vira rota
document.querySelector('.pular').addEventListener('click', (e) => { e.preventDefault(); focarTitulo(); });

const consultoria = document.getElementById('falar-consultoria');
consultoria.href = linkDaConsultoria();
consultoria.textContent = CONFIG.textos.consultoria;
consultoria.target = '_blank'; // o WhatsApp abre noutra aba: a pessoa não sai da ferramenta
consultoria.rel = 'noopener';

const aviso = document.getElementById('aviso-versao');
aviso.textContent = CONFIG.textos.novaVersao;

lerGuardado();
const lugar = lugarInicial(location.hash, armazenamento.lerTela());
ctx.tela = { semana: lugar.semana, dia: lugar.dia };
if (location.hash !== lugar.rota) history.replaceState(null, '', lugar.rota);
desenhar(false);

addEventListener('hashchange', () => desenhar(true));
addEventListener('storage', (e) => {
  if (e.key === null || e.key === 'escala5x2:dados' || e.key === 'escala5x2:liberado') recarregar();
});

iniciarAtualizacao({
  aoAcharVersaoNova: (_n, atualizarAgora) => {
    aviso.hidden = false;
    aviso.addEventListener('click', atualizarAgora); // mesma função: ouvir de novo não duplica
  },
  antesDeRecarregar: guardarLugar,
});

prepararImagem();
