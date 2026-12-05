// Passo 3 do modo completo: gerar a escala, ver e conferir. Cada toque grava na hora; montar() nunca escreve.
import { gerar, situacaoDaEscala } from '../dados/situacao.js';
import { validarLoja } from '../dados/loja.js';
import { montarSemana } from '../motor/apresentacao.js';
import { LONGOS, periodoDaSemana, segundaEmCurso, somarDias } from '../motor/calendario.js';
import { hhmm, medirTurno } from '../motor/tempo.js';
import { folhaDaSemana, partirEmPartes } from '../saidas/folha.js';
import { folhaDoContador } from '../saidas/folha-contador.js';
import { abrirParaImprimir, compartilharFolha, compartilharFolhaDoContador, desenharFolhaDoContador } from '../saidas/imagem-escala.js';
import { modoDeImpressao, montarImpressao } from '../saidas/impressao.js';
import { textoDaSemana } from '../saidas/texto-whatsapp.js';
import { alerta, limparAvisos } from './avisos.js';
import { abrirAjuste } from './ajuste.js';
import { pedirCopia, salvarCopia } from './copia.js';
import { confirmar, el, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, marcar } from './horario.js';
import { textoDoAchado, textoDoErro } from './mensagens.js';
import { montarVista } from './vista-escala.js';

const ligacao = (ctx, id, rota, texto) => el('a', { id, href: rota, click: (e) => { e.preventDefault(); ctx.ir(rota); } }, texto);
const comPapel = (no) => { no.setAttribute('role', 'status'); return no; };

function avisoDoPorQueNao(ctx, porQueNao) {
  const { textos, limites } = ctx.config;
  if (porQueNao === 'noturno-suspenso') {
    return alerta([`${textos.noturnoSuspenso}. Para gerar já, ajuste o horário da loja para ficar entre ${hhmm(limites.noiteFim)} e ${hhmm(limites.noiteInicio)}. `,
      ligacao(ctx, 'ir-para-loja', '#/loja', 'Abrir o passo Loja')], 'aviso');
  }
  if (porQueNao === 'loja-invalida') {
    const erros = [...new Set(validarLoja(ctx.dados.loja, ctx.config).map((e) => `${e.dia === null ? '' : `${LONGOS[e.dia]}: `}${textoDoErro(e.erro, ctx.config)}`))];
    return alerta([`Antes de gerar, corrija o horário da loja: ${erros.join('; ')}. `, ligacao(ctx, 'ir-para-loja', '#/loja', 'Abrir o passo Loja')], 'erro');
  }
  return alerta(['Cadastre pelo menos uma pessoa para gerar a escala. Quem está marcado como “fora desta escala” não conta. ',
    ligacao(ctx, 'ir-para-equipe', '#/equipe', 'Abrir o passo Equipe')], 'aviso');
}

function semanasParaEscolher(emCurso, primeira) {
  const datas = Array.from({ length: 8 }, (_, i) => somarDias(emCurso, 7 * i));
  return (datas.includes(primeira) ? datas : [...datas, primeira]).sort();
}

function formulario(ctx, s, primeira) {
  const { opcoes } = ctx.dados;
  const seletor = el('select', { id: 'primeira-semana', change: () => ctx.mudar((d) => { d.opcoes.primeiraSemana = seletor.value; }) },
    semanasParaEscolher(segundaEmCurso(ctx.hoje()), primeira).map((data) =>
      el('option', { value: data, selected: data === primeira }, `segunda-feira, ${periodoDaSemana(data, 0).inicioCompleto}`)));
  return el('form', { id: 'opcoes-da-escala', submit: (e) => e.preventDefault() },
    campo('primeira-semana', 'Primeira semana', seletor, 'campo', el('p', { class: 'ajuda' }, 'sempre uma segunda-feira')),
    s.primeiraSemanaNoPassado && el('div', { id: 'outra-escala-linha' },
      el('p', {}, `Esta escala começa em ${periodoDaSemana(opcoes.primeiraSemana, 0).inicioCompleto}.`),
      el('button', {
        id: 'outra-escala', type: 'button', class: 'botao-secundario',
        click: () => { ctx.mudar((d) => { d.opcoes.primeiraSemana = s.semanaSugerida; }); document.getElementById('gerar')?.focus(); },
      }, `Fazer outra escala a partir de ${periodoDaSemana(s.semanaSugerida, 0).inicio}`)),
    marcar('opcao-domingo', ctx.config.textos.opcaoDomingo, opcoes.domingoComercio, (v) => ctx.mudar((d) => { d.opcoes.domingoComercio = v; })),
    marcar('opcao-convencao', ctx.config.textos.opcaoConvencao, opcoes.convencao, (v) => ctx.mudar((d) => { d.opcoes.convencao = v; })));
}

function botaoGerar(ctx, s, primeira) {
  const botao = el('button', {
    id: 'gerar', type: 'button', class: 'botao-primario', disabled: !s.podeGerar,
    click: async () => {
      if (s.temAjusteManual && !await confirmar({
        titulo: 'Gerar de novo?', texto: 'Os ajustes feitos à mão nesta escala serão descartados. Não dá para desfazer.', acao: 'Gerar de novo', destrutiva: true,
      })) return;
      botao.disabled = true; botao.setAttribute('aria-busy', 'true'); botao.textContent = 'Gerando…';
      setTimeout(() => { // dá tempo de o navegador pintar o botão antes do trabalho
        try {
          limparAvisos();
          ctx.tela.semana = 0; ctx.tela.dia = 0;
          const ok = ctx.mudar((d) => { d.opcoes.primeiraSemana = primeira; d.escala = gerar(d, ctx.config).escala; });
          const titulo = document.getElementById('resultado-titulo');
          if (ok && titulo && document.getElementById('avisos').childElementCount === 0) {
            titulo.focus({ preventScroll: true }); titulo.scrollIntoView({ block: 'start' });
            return;
          }
        } catch {
          ctx.redesenhar();
          ctx.avisar('a escala não pôde ser gerada; tente de novo', 'erro');
        }
        // o botão em uso perdeu o foco ao ficar desabilitado
        document.getElementById('gerar')?.focus({ preventScroll: true });
      }, 30);
    },
  }, s.temEscala ? 'Gerar de novo' : 'Gerar escala');
  return botao;
}

function conferencia(ctx, s, entradas) {
  const { semana } = ctx.tela;
  const lista = (itens) => el('ul', {}, itens.map((t) => el('li', {}, t)));
  const textos = (nivel, naSemana) => s.achados
    .filter((a) => a.nivel === nivel && (!naSemana || (a.semana === semana && a.regra !== 'falta-cobertura')))
    .map((a) => textoDoAchado(a, entradas, ctx.config));
  const erros = textos('erro', false), avisos = textos('aviso', true);
  const arredonda = ctx.dados.escala.turnos.some((t) => medirTurno(t, ctx.config).reduzidosMin > 0);
  const { textos: fixos } = ctx.config;
  return [
    el('h2', { id: 'conferencia-titulo' }, 'Conferência'),
    erros.length > 0 ? alerta(lista(erros), 'erro') : comPapel(alerta('A conferência não encontrou erro nas quatro semanas.', 'sucesso')),
    avisos.length > 0 && comPapel(alerta(lista(avisos), 'aviso')),
    comPapel(alerta(lista([...textos('info', true), !ctx.dados.opcoes.convencao && fixos.semAcordo, fixos.virada, arredonda && fixos.arredondamento].filter(Boolean)), 'info')),
  ];
}

function motivoDaSaidaBloqueada(ctx, s) {
  const bloqueados = 'Imprimir, WhatsApp e a folha para o contador ficam bloqueados';
  if (s.bloqueios.includes('noturno-suspenso')) return `${bloqueados}: ${ctx.config.textos.noturnoSuspenso}.`;
  if (s.bloqueios.includes('desatualizada')) return `${bloqueados} enquanto a escala estiver desatualizada. Toque em “Gerar de novo”.`;
  return `${bloqueados} enquanto a conferência tiver erro. Corrija os itens marcados como erro na conferência, ou toque em “Gerar de novo”.`;
}

// Imprimir pela impressora do navegador: monta as folhas dentro da tela e chama a impressão quando o logo está pronto.
function imprimirNormal(ctx) {
  document.getElementById('impressao')?.remove();
  const folhas = montarImpressao(ctx.dados, { comFolhaDoContador: ctx.tela.comFolhaDoContador === true }, ctx.config);
  document.getElementById('tela').append(folhas);
  const pendentes = [...folhas.querySelectorAll('img')].filter((img) => !img.complete);
  if (pendentes.length === 0) window.print();
  else Promise.all(pendentes.map((img) => new Promise((ok) => { img.onload = img.onerror = ok; }))).then(() => window.print());
}

async function enviarTexto(ctx, texto) {
  if (navigator.share) {
    try { await navigator.share({ text: texto }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(texto); ctx.avisar('texto copiado', 'sucesso'); }
  catch {
    // último recurso: o texto numa caixa, para a pessoa selecionar e copiar à mão
    const caixa = el('textarea', { id: 'texto-para-copiar', class: 'texto-para-copiar', readonly: true, rows: 10, 'aria-label': 'Texto da escala para copiar' }, texto);
    ctx.avisar(['este aparelho não deixou copiar o texto. Toque na caixa abaixo, selecione tudo e copie à mão.', caixa], 'erro');
    caixa.focus({ preventScroll: true });
    caixa.select();
  }
}

// Salvar e levar. No atalho do iPhone, Imprimir e a folha do contador compartilham imagens; fora dele, imprimem a folha montada.
function saidas(ctx, s, entradas) {
  const botao = (id, texto, aoTocar, desabilitado = false) => el('button', { id, type: 'button', class: 'botao-secundario', disabled: desabilitado, click: aoTocar }, texto);
  const imagem = modoDeImpressao(ctx.aparelho) === 'imagem';
  const nome = ctx.dados.loja.nome || 'Loja';
  const modelo = montarSemana(entradas, ctx.dados.escala.turnos, ctx.tela.semana, ctx.config);
  const partes = imagem ? partirEmPartes(folhaDaSemana(nome, modelo, ctx.tela.semana, ctx.config)) : [];
  let proxima = 0, reabrir = null; // proxima: a parte que o próximo toque envia; reabrir: o que o último "recusada" deixou
  const rotulo = () => (partes.length > 1 ? `Imprimir parte ${proxima + 1} de ${partes.length}` : 'Imprimir');
  const avancar = () => { proxima = (proxima + 1) % partes.length; imprimir.textContent = rotulo(); };
  const abrir = el('button', { id: 'abrir-para-imprimir', type: 'button', class: 'botao-secundario', hidden: true, click: () => reabrir?.() }, ctx.config.textos.abrirParaImprimir);
  const depois = (resposta, aoAbrir) => {
    reabrir = resposta === 'recusada' ? aoAbrir : null;
    abrir.hidden = resposta !== 'recusada';
    if (abrir.hidden) return;
    ctx.avisar(`Este aparelho não abriu o compartilhamento. Toque em “${ctx.config.textos.abrirParaImprimir}” para ver a imagem e imprimir de lá.`, 'aviso');
    abrir.focus();
  };
  // a imagem pode não sair do desenho: sem isso o toque no botão não faria nada
  const abrirImagem = async (...args) => {
    if (await abrirParaImprimir(...args)) return true;
    ctx.avisar('não foi possível preparar a imagem; tente de novo', 'erro');
    return false;
  };
  const imprimir = botao('imprimir', imagem ? rotulo() : 'Imprimir', async () => {
    if (!imagem) return imprimirNormal(ctx);
    const parte = partes[proxima];
    const r = await compartilharFolha(parte);
    if (r === 'compartilhada') avancar();
    depois(r, async () => { if (await abrirImagem(parte) && partes[proxima] === parte) avancar(); });
  }, !s.podeSair);
  const contador = botao('folha-contador', 'Folha para o contador', async () => {
    const c = folhaDoContador(ctx.dados, ctx.config);
    depois(await compartilharFolhaDoContador(c), () => abrirImagem(c, desenharFolhaDoContador,'Folha para o contador pronta para imprimir'));
  }, !s.podeSair);
  return [
    el('h2', { id: 'saidas-titulo' }, 'Salvar e levar'),
    s.lembrarDeSalvarCopia && alerta('Salve uma cópia: a equipe como está agora ainda não foi guardada em arquivo.', 'info'),
    el('div', { class: 'acoes' },
      botao('salvar-copia', 'Salvar cópia', () => salvarCopia(ctx)),
      botao('abrir-copia', 'Abrir cópia', () => pedirCopia(ctx)),
      !imagem && s.podeSair && marcar('incluir-contador', 'Incluir a folha para o contador', ctx.tela.comFolhaDoContador === true, (v) => {
        ctx.tela.comFolhaDoContador = v;
        document.getElementById('impressao')?.remove();
      }),
      imprimir,
      imagem && contador,
      imagem && abrir,
      botao('whatsapp', 'WhatsApp', () => enviarTexto(ctx, textoDaSemana(nome, modelo, ctx.tela.semana, ctx.config)), !s.podeSair)),
    !s.podeSair && el('p', { id: 'saida-bloqueada' }, motivoDaSaidaBloqueada(ctx, s)),
  ];
}

function resultado(ctx, s, entradas) {
  const { opcoes, escala } = ctx.dados;
  return [
    el('h2', { id: 'resultado-titulo', tabindex: '-1' },
      `Escala de ${periodoDaSemana(opcoes.primeiraSemana, 0).inicioCompleto} a ${periodoDaSemana(opcoes.primeiraSemana, ctx.config.limites.semanas - 1).fimCompleto}`),
    s.podeAjustar && el('p', { id: 'ajuste-dica', class: 'ajuda' }, 'Toque no dia de uma pessoa para trocar folga e trabalho ou mudar o horário.'),
    ...montarVista(ctx, entradas, escala.turnos, { aoTocarNoDia: s.podeAjustar ? (pessoaId, dia) => abrirAjuste(ctx, pessoaId, dia) : undefined }),
    ...(s.podeAjustar ? conferencia(ctx, s, entradas) : []),
    ...saidas(ctx, s, entradas),
  ];
}

export function montar(ctx) {
  const s = situacaoDaEscala(ctx.dados, ctx.hoje(), ctx.config);
  const { opcoes, escala } = ctx.dados;
  const entradas = { loja: ctx.dados.loja, equipe: ctx.dados.equipe, opcoes };
  // só mostra a semana sugerida; ela é gravada quando a pessoa gera ou escolhe outra
  const primeira = escala === null && (opcoes.primeiraSemana === '' || opcoes.primeiraSemana < segundaEmCurso(ctx.hoje())) ? s.semanaSugerida : opcoes.primeiraSemana;
  return [
    indicadorDePassos(ctx, '#/escala'),
    el('h1', {}, 'Escala'),
    el('p', {}, 'A escala cobre quatro semanas, de segunda a domingo, a partir da primeira semana escolhida.'),
    formulario(ctx, s, primeira),
    s.desatualizada && alerta(ctx.config.textos.desatualizada, 'aviso'),
    s.porQueNao && avisoDoPorQueNao(ctx, s.porQueNao),
    el('div', { class: 'acoes' }, botaoGerar(ctx, s, primeira)),
    ...(escala ? resultado(ctx, s, entradas) : []),
    voltarAoInicio(ctx),
  ].filter(Boolean);
}
