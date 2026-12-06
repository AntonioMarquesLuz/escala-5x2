// A folha impressa (A4 deitado) montada na página para o botão Imprimir. Nada toca o documento ao importar.
import { CONFIG } from '../config.js';
import { montarSemana } from '../motor/apresentacao.js';
import { el } from '../tela/dom.js';
import { folhaDaSemana } from './folha.js';
import { folhaDoContador, partesDaFolhaDoContador } from './folha-contador.js';

/** 'imagem' só no atalho do iPhone: lá a impressão é a imagem compartilhada. */
export const modoDeImpressao = (aparelho) => (aparelho.ios && aparelho.atalho ? 'imagem' : 'normal');

const logo = () => el('img', { src: 'marca/logo-nome-escuro.svg', alt: 'Taina Estenio' });
const topo = (loja, segunda) => el('div', { class: 'topo' }, logo(), el('div', {},
  el('span', { class: 'loja' }, loja), el('span', { class: 'periodo' }, segunda)));
const pe = (...paragrafos) => el('div', { class: 'pe' }, ...paragrafos);
const celula = (c) => el('td', {}, c[0], c[1] && el('small', {}, c[1]));

function linhaDaPessoa(l) {
  return el('tbody', {},
    el('tr', {}, el('th', { scope: 'row' }, l.nome, l.funcao && el('small', {}, l.funcao)),
      ...l.celulas.map(celula), el('td', { class: 'ciente' })),
    l.noturno !== null && el('tr', { class: 'noturna' }, el('td', { colspan: '9' }, l.noturno)));
}

const linhaDoTotal = (rotulo, valores) => el('tr', {},
  el('th', { scope: 'row' }, rotulo), ...valores.map((v) => el('td', {}, String(v))), el('td'));

function folhaDaSemanaImpressa(f) {
  return el('section', { class: 'folha' },
    el('table', { class: 'quadro' },
      el('colgroup', {}, el('col', { class: 'col-pessoa' }), ...f.colunas.map(() => el('col')), el('col', { class: 'col-ciente' })),
      el('thead', {},
        el('tr', {}, el('th', { colspan: '9' }, topo(f.loja, `${f.titulo} · ${f.periodo}`))),
        el('tr', {}, el('th', { scope: 'col' }, 'Pessoa'),
          ...f.colunas.map((c) => el('th', { scope: 'col' }, `${c.dia} ${c.data}`, c.feriado && el('small', {}, 'feriado'))),
          el('th', { scope: 'col' }, 'Ciente'))),
      ...f.linhas.map(linhaDaPessoa),
      el('tbody', { class: 'totais' },
        linhaDoTotal('Trabalhando', f.trabalhando), linhaDoTotal('Abre', f.abre), linhaDoTotal('Fecha', f.fecha))),
    pe(el('p', { class: 'assinar' }, el('span', {}, 'Responsável:'), el('span', { class: 'traco' }), el('span', {}, f.rodape.vigencia)),
      el('p', {}, f.rodape.aviso), el('p', {}, f.rodape.assinatura)));
}

function folhaDoContadorImpressa(c) {
  return el('section', { class: 'folha contador' },
    topo(c.loja, c.titulo),
    el('div', { class: 'colunas' }, partesDaFolhaDoContador(c).map((p) => el('section', {},
      el('h3', {}, p.titulo),
      p.linhas.length > 0 && el('ul', {}, p.linhas.map((t) => el('li', {}, t))),
      Array.from({ length: p.emBranco }, () => el('div', { class: 'pauta' }))))),
    pe(el('p', {}, c.rodape.aviso), el('p', {}, c.rodape.assinatura)));
}

/** Um nó solto com as quatro semanas (e, se pedido, a folha do contador); quem chama o põe na página. */
export function montarImpressao(dados, { comFolhaDoContador }, config = CONFIG) {
  const { loja, equipe, opcoes } = dados;
  const semanas = Array.from({ length: config.limites.semanas }, (_, s) =>
    folhaDaSemanaImpressa(folhaDaSemana(loja.nome || 'Loja', montarSemana({ loja, equipe, opcoes }, dados.escala.turnos, s, config), s, config)));
  return el('div', { id: 'impressao' }, ...semanas, comFolhaDoContador === true && folhaDoContadorImpressa(folhaDoContador(dados, config)));
}
