import { VERSAO } from './versao.js';
import { CONFIG, linkDaConsultoria } from './config.js';
import { iniciarAtualizacao } from './atualizacao.js';
import { aparelhoAtual } from './aparelho.js';
import { criarArmazenamento } from './dados/armazenamento.js';
import { dadosVazios, validarDados } from './dados/formato.js';
import { prepararImagem } from './saidas/imagem-escala.js';
import { DO_MODO_COMPLETO, ROTAS, lugarInicial } from './tela/rotas.js';
import { el, redesenharTela, trocarTela, focarTitulo, confirmar } from './tela/dom.js';
import { avisosFixos, limparAvisos, mostrarAviso } from './tela/avisos.js';
import { decidirEntrada, montarEntrada } from './tela/acesso.js';
import * as inicio from './tela/inicio.js';
import * as simular from './tela/simular.js';
import * as passoLoja from './tela/passo-loja.js';
import * as passoJornadas from './tela/passo-jornadas.js';
import * as passoEquipe from './tela/passo-equipe.js';
import * as passoEscala from './tela/passo-escala.js';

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
  dados: dadosVazios(), guardado: false, naoGravado: false, ilegivel: null, formatoNovo: false, tela: { semana: 0, dia: 0 }, simulacao: null,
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
  ctx.formatoNovo = r.motivo === 'formato-novo';
  ctx.naoGravado = false; // o que está na tela acabou de vir do guardado
  if (ctx.guardado) pedirPersistencia();
}

// Recarregar a página apagaria estes dados: eles só existem nesta janela.
const dadosSoNaMemoria = () => ctx.naoGravado || (soMemoria && ctx.guardado);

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
    ctx.dados = validarDados(copia).dados; // fica só na memória desta janela
    ctx.naoGravado = true;
    mostrarAviso('este aparelho não deixou salvar; salve uma cópia agora', 'aviso');
  } else mostrarAviso('esta alteração não pôde ser guardada; os dados anteriores continuam', 'erro');
  const guardou = r.ok || r.motivo === 'sem-espaco';
  if (redesenhar || !guardou) ctx.redesenhar();
  return guardou;
}

const TELAS = {
  '#/': inicio.montar,
  '#/simular': simular.montar,
  '#/loja': passoLoja.montar,
  '#/jornadas': passoJornadas.montar,
  '#/equipe': passoEquipe.montar,
  '#/escala': passoEscala.montar,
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

// Tela que quebra não pode prender a pessoa (no atalho do iPhone não há endereço para digitar):
// o lugar do app vira o início, que tem "Salvar cópia", e o lugar guardado também, para a próxima abertura não voltar à tela quebrada.
function nosOuInicio(rota) {
  try { return nosDaRota(rota); } catch (erro) { console.error(erro); }
  if (rota !== '#/') {
    history.replaceState(null, '', '#/');
    ctx.tela = { semana: 0, dia: 0 };
    guardarLugar();
    try {
      const nos = nosDaRota('#/');
      mostrarAviso('não foi possível abrir aquela tela. Seus dados continuam guardados neste aparelho; salve uma cópia por segurança', 'aviso');
      return nos;
    } catch (erro) { console.error(erro); }
  }
  return [el('h1', {}, 'Gerador de Escalas 5x2'),
    el('p', {}, 'Não foi possível abrir a ferramenta agora. Seus dados continuam guardados neste aparelho. Feche a ferramenta e abra de novo.')];
}

// navegando: limpa o aviso passageiro, guarda o lugar e leva o foco ao título; senão só redesenha no lugar
function desenhar(navegando) {
  const rota = rotaAtual();
  if (!navegando) { redesenharTela(...nosOuInicio(rota)); return; }
  limparAvisos();
  const nos = nosOuInicio(rota); // antes de guardar o lugar: se a tela quebrar, o que se guarda é o início
  guardarLugar();
  trocarTela(...nos);
}

function ir(rota) {
  if (location.hash !== rota) history.pushState(null, '', rota);
  desenhar(true);
}

// Partida
// Sem structuredClone o módulo para aqui, antes de escrever na tela: a frase de js/antigo.js continua à vista.
if (typeof structuredClone !== 'function') throw new Error('navegador antigo');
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

// Os ouvintes e a busca de versão nova vêm antes do primeiro desenho: tela quebrada não pode impedir a correção de chegar.
addEventListener('hashchange', () => desenhar(true));
addEventListener('storage', (e) => {
  if (dadosSoNaMemoria()) return; // recarregar apagaria o que só existe nesta janela
  if (e.key === null || e.key === 'escala5x2:dados' || e.key === 'escala5x2:liberado') recarregar();
});

// Função fixa: ouvir de novo não duplica. Com dados só na memória, atualizar os apaga: pergunta antes.
let atualizarAgora = () => {};
aviso.addEventListener('click', async () => {
  if (dadosSoNaMemoria() && !await confirmar({
    titulo: 'Atualizar agora?',
    texto: 'Seus dados estão só nesta janela. Se atualizar agora, eles serão apagados. Salve uma cópia antes (botão "Salvar cópia" na tela inicial).',
    acao: 'Atualizar e apagar',
    destrutiva: true,
  })) return;
  atualizarAgora();
});

// A busca de versão nova nunca pode impedir o primeiro desenho.
try {
  iniciarAtualizacao({
    aoAcharVersaoNova: (_n, atualizar) => {
      atualizarAgora = atualizar;
      aviso.hidden = false;
    },
    antesDeRecarregar: guardarLugar,
    dadosSoNaMemoria,
  });
} catch (erro) { console.error(erro); }

lerGuardado();
const lugar = lugarInicial(location.hash, armazenamento.lerTela());
ctx.tela = { semana: lugar.semana, dia: lugar.dia };
if (location.hash !== lugar.rota) history.replaceState(null, '', lugar.rota);
desenhar(false);

prepararImagem();
