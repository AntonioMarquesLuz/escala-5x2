// Passo 4 do modo completo: gerar a escala, ver e conferir. Cada toque grava na hora; montar() nunca escreve.
import { validarJornada } from '../dados/jornadas.js';
import { gerar, situacaoDaEscala } from '../dados/situacao.js';
import { montarSemana } from '../motor/apresentacao.js';
import { periodoDaSemana, segundaEmCurso, somarDias } from '../motor/calendario.js';
import { calcularCobertura } from '../motor/cobertura.js';
import { formatarMinutos, hhmm, medirTurno } from '../motor/tempo.js';
import { envioDaEscala } from '../saidas/envio-imagens.js';
import { modoDeImpressao, montarImpressao } from '../saidas/impressao.js';
import { textoDasSemanas } from '../saidas/texto-whatsapp.js';
import { alerta, limparAvisos } from './avisos.js';
import { pedirCopia, salvarCopia } from './copia.js';
import { abrirDia } from './dia-na-escala.js';
import { confirmar, el, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, marcar } from './horario.js';
import { textoDoAchado, textoDosErrosDaLoja, textosDaConferencia } from './mensagens.js';
import { abrirPessoa } from './pessoa-na-escala.js';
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
    return alerta([`Antes de gerar, corrija o horário da loja: ${textoDosErrosDaLoja(ctx.dados.loja, ctx.config)}. `, ligacao(ctx, 'ir-para-loja', '#/loja', 'Abrir o passo Loja')], 'erro');
  }
  if (porQueNao === 'almoco-fixo-invalido') {
    const j = ctx.dados.jornadas.find((x) => validarJornada(x, ctx.config).some((e) => e.startsWith('almoco')));
    return alerta([`Antes de gerar, corrija o almoço fixo da jornada ${j.nome}. `, ligacao(ctx, 'ir-para-jornadas', '#/jornadas', 'Abrir o passo Jornadas')], 'erro');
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

export function fraseSemErro(faltaMin) {
  const base = 'Nenhuma regra da CLT foi quebrada nas quatro semanas.';
  return faltaMin > 0 ? `${base} Mas ficaram ${formatarMinutos(faltaMin)} sem gente suficiente; veja os avisos amarelos em cada dia. Isso não impede imprimir.` : base;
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
    erros.length > 0 ? alerta(lista(erros), 'erro') : comPapel(alerta(fraseSemErro(calcularCobertura(entradas.loja, ctx.dados.escala.turnos, ctx.config).faltaTotalMin), 'sucesso')),
    avisos.length > 0 && comPapel(alerta(lista(avisos), 'aviso')),
    comPapel(alerta(lista([...textos('info', true), !ctx.dados.opcoes.convencao && fixos.semAcordo, fixos.virada, arredonda && fixos.arredondamento].filter(Boolean)), 'info')),
  ];
}

function motivoDaSaidaBloqueada(ctx, s) {
  const bloqueados = 'Imprimir, WhatsApp e a folha para o contador ficam bloqueados';
  if (s.bloqueios.includes('noturno-suspenso')) return `${bloqueados}: ${ctx.config.textos.noturnoSuspenso}.`;
  if (s.bloqueios.includes('desatualizada')) return `${bloqueados} enquanto a escala estiver desatualizada. Toque em “Gerar de novo”.`;
  return `${bloqueados} enquanto a conferência tiver erro. Corrija os itens marcados como erro na conferência, ou toque em “Gerar de novo”. O “Rascunho para o contador” sai mesmo assim.`;
}

// Imprimir pela impressora do navegador: monta as folhas dentro da tela e chama a impressão.
function imprimirNormal(ctx, rascunho = null) {
  document.getElementById('impressao')?.remove();
  const folhas = montarImpressao(ctx.dados, { comFolhaDoContador: ctx.tela.comFolhaDoContador === true, rascunho }, ctx.config);
  document.getElementById('tela').append(folhas);
  window.print();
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

// Um compartilhar por vez: com um aberto, é o segundo pedido que o iPhone recusa, e viria um aviso falso.
// Se o compartilhar nunca responder, a trava solta sozinha depois deste tempo, contado do toque.
const TEMPO_LIMITE_ENVIO_MS = 15000;
let enviando = false;
let envioAtual = 0; // número do último envio começado: o que termina velho não mexe no novo

// Salvar e levar. No atalho do iPhone, Imprimir e a folha do contador compartilham imagens; fora dele, imprimem a folha montada.
function saidas(ctx, s, entradas) {
  const botao = (id, texto, aoTocar, desabilitado = false) => el('button', { id, type: 'button', class: 'botao-secundario', disabled: desabilitado, click: aoTocar }, texto);
  const imagem = modoDeImpressao(ctx.aparelho) === 'imagem';
  const nome = ctx.dados.loja.nome || 'Loja';
  // o rascunho vem sempre da conferência destes mesmos dados: o envio é guardado por `dados`
  const textos = s.podeRascunho ? textosDaConferencia(s.achados, entradas, ctx.config) : null;
  // no atalho, as imagens são preparadas já, para o toque compartilhar na hora; as do Imprimir primeiro, depois as do rascunho
  if (imagem && s.podeSair) [false, true].forEach((c) => envioDaEscala(ctx.dados, c, ctx.config));
  if (imagem && textos) envioDaEscala(ctx.dados, true, ctx.config, textos);
  let recusado = null; // qual envio o aparelho não compartilhou (com ou sem contador, ou o rascunho) e o texto das imagens dele; o envio em si pode ter sido descartado
  const abrir = el('button', {
    id: 'abrir-para-imprimir', type: 'button', class: 'botao-secundario', hidden: true,
    click: async () => {
      // as imagens podem não sair do desenho: sem isso o toque no botão não faria nada
      // pedido de novo: se o desenho falhou, o envio guardado já foi descartado e este prepara outro
      if (recusado && !await envioDaEscala(ctx.dados, recusado.comContador, ctx.config, recusado.rascunho).abrirParaImprimir(recusado.alt)) ctx.avisar('não foi possível preparar as imagens; tente de novo', 'erro');
    },
  }, ctx.config.textos.abrirParaImprimir);
  const enviar = async (tocado, comContador, alt, rascunho = null) => {
    if (enviando) return;
    enviando = true;
    const meu = ++envioAtual;
    const texto = tocado.textContent;
    tocado.textContent = 'Preparando…'; tocado.setAttribute('aria-busy', 'true');
    let solto = false;
    const soltar = () => {
      if (solto) return;
      solto = true;
      enviando = false;
      tocado.textContent = texto; tocado.removeAttribute('aria-busy');
    };
    const limite = setTimeout(soltar, TEMPO_LIMITE_ENVIO_MS);
    try {
      // pedido na hora do toque: o envio que falhou foi descartado, e este prepara de novo
      const envio = envioDaEscala(ctx.dados, comContador, ctx.config, rascunho);
      const r = await envio.compartilhar();
      if (meu !== envioAtual) return; // já começou outro envio: este resultado é velho
      recusado = r === 'recusada' ? { comContador, alt, rascunho } : null;
      abrir.hidden = !recusado;
      if (abrir.hidden) return;
      ctx.avisar(`Este aparelho não abriu o compartilhamento. Toque em “${ctx.config.textos.abrirParaImprimir}” para ver as imagens e imprimir de lá.`, 'aviso');
      abrir.focus();
    } finally {
      clearTimeout(limite);
      soltar();
    }
  };
  const imprimir = botao('imprimir', 'Imprimir', () => (imagem ? enviar(imprimir, false, 'Escala pronta para imprimir') : imprimirNormal(ctx)), !s.podeSair);
  const contador = botao('folha-contador', 'Folha para o contador', () => enviar(contador, true, 'Folha para o contador e escala prontas para imprimir'), !s.podeSair);
  const rascunhoBotao = el('button', {
    id: 'rascunho', type: 'button', class: 'botao-secundario', 'aria-describedby': 'rascunho-ajuda', disabled: !s.podeRascunho,
    click: () => (imagem ? enviar(rascunhoBotao, true, 'Rascunho para o contador e escala prontos para imprimir', textos) : imprimirNormal(ctx, textos)),
  }, 'Rascunho para o contador');
  const whatsapp = () => {
    const modelos = Array.from({ length: ctx.config.limites.semanas }, (_, i) => montarSemana(entradas, ctx.dados.escala.turnos, i, ctx.config));
    return enviarTexto(ctx, textoDasSemanas(nome, modelos, ctx.config));
  };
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
      rascunhoBotao,
      imagem && abrir,
      botao('whatsapp', 'WhatsApp', whatsapp, !s.podeSair)),
    el('p', { id: 'rascunho-ajuda', class: 'ajuda' }, 'Sai mesmo com erro, marcado como rascunho e com a lista da conferência. Para montar junto à distância, mande ao contador o arquivo de “Salvar cópia”: ele abre no navegador.'),
    !s.podeSair && el('p', { id: 'saida-bloqueada' }, motivoDaSaidaBloqueada(ctx, s)),
  ];
}

function resultado(ctx, s, entradas) {
  const { opcoes, escala } = ctx.dados;
  return [
    el('h2', { id: 'resultado-titulo', tabindex: '-1' },
      `Escala de ${periodoDaSemana(opcoes.primeiraSemana, 0).inicioCompleto} a ${periodoDaSemana(opcoes.primeiraSemana, ctx.config.limites.semanas - 1).fimCompleto}`),
    el('p', { id: 'ajuste-dica', class: 'ajuda' }, s.podeAjustar
      ? 'Toque ou clique no dia de uma pessoa para ver a entrada, o almoço e a saída. No nome, troca a jornada. Os horários se mudam em Jornadas.'
      : 'Toque ou clique no nome de uma pessoa para trocar a jornada dela. Os horários se mudam em Jornadas.'),
    ...montarVista(ctx, entradas, escala.turnos, {
      aoTocarNoDia: s.podeAjustar ? (pessoaId, dia) => abrirDia(ctx, pessoaId, dia) : undefined,
      aoTocarNoNome: (pessoaId) => abrirPessoa(ctx, pessoaId),
      achados: s.podeAjustar ? s.achados : [],
    }),
    ...(s.podeAjustar ? conferencia(ctx, s, entradas) : []),
    ...saidas(ctx, s, entradas),
  ];
}

export function montar(ctx) {
  const s = situacaoDaEscala(ctx.dados, ctx.hoje(), ctx.config);
  const { opcoes, escala } = ctx.dados;
  const entradas = { loja: ctx.dados.loja, equipe: ctx.dados.equipe, opcoes, jornadas: ctx.dados.jornadas };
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
