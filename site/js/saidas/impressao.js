// A folha impressa (A4 deitado) montada na página para o botão Imprimir. Nada toca o documento ao importar.
import { CONFIG } from '../config.js';
import { montarSemana } from '../motor/apresentacao.js';
import { el } from '../tela/dom.js';
import { folhaDaSemana } from './folha.js';
import { comoRascunho, folhaDoContador, folhasDaConferencia, partesDaFolhaDoContador } from './folha-contador.js';

/** 'imagem' só no atalho do iPhone: lá a impressão é a imagem compartilhada. */
export const modoDeImpressao = (aparelho) => (aparelho.ios && aparelho.atalho ? 'imagem' : 'normal');

/** Topo centralizado, sem logo: a loja e, embaixo, o título em negrito e o período. */
const topo = (loja, titulo, periodo) => el('div', { class: 'topo' },
  el('div', { class: 'loja' }, loja),
  el('div', { class: 'semana' }, el('b', {}, titulo), periodo && ` · ${periodo}`));
const pe = (...paragrafos) => el('div', { class: 'pe' }, ...paragrafos);
// Horário começa com dígito; o resto é rótulo (Folga, Não pode, Sem turno). Igual à imagem.
const celula = (c) => el('td', {}, /^\d/.test(c[0])
  ? [el('span', { class: 'hora' }, c[0]), c[1] && el('span', { class: 'almoco' }, c[1])]
  : el('span', { class: 'fora' }, c[0].toUpperCase()));

// Com conta noturna, a pessoa e o Ciente ocupam duas linhas e a conta fica sob os sete dias.
function linhaDaPessoa(l) {
  const alto = l.noturno !== null ? '2' : '1';
  return el('tbody', { class: 'pessoa' },
    el('tr', { class: l.noturno !== null ? 'principal com-conta' : 'principal' },
      el('th', { scope: 'row', rowspan: alto }, el('span', { class: 'nome' }, l.nome), l.funcao && el('span', { class: 'funcao' }, l.funcao)),
      ...l.celulas.map(celula), el('td', { class: 'ciente', rowspan: alto })),
    l.noturno !== null && el('tr', { class: 'conta' }, el('td', { colspan: '7' }, l.noturno)));
}

const linhaDoTotal = (rotulo, valores, classe) => el('tr', {},
  el('th', { scope: 'row' }, rotulo), ...valores.map((v) => el('td', {}, classe ? el('span', { class: classe }, String(v)) : String(v))), el('td'));

// A folha larga (linhas altas) comporta 6 linhas de pessoa ou de conta noturna; acima disso fica "apertada", para a semana,
// com os totais, caber numa página só (7 pessoas, todas com hora noturna, é o caso do bar). Com mais de 10 pessoas, o horário encolhe mais.
export const LINHAS_NA_FOLHA_LARGA = 6, PESSOAS_NA_FOLHA_APERTADA = 10;
export const classeDaFolha = (f) => {
  const linhas = f.linhas.length + f.linhas.filter((l) => l.noturno !== null).length;
  if (linhas <= LINHAS_NA_FOLHA_LARGA) return 'folha';
  return f.linhas.length > PESSOAS_NA_FOLHA_APERTADA ? 'folha apertada muito-apertada' : 'folha apertada';
};

function folhaDaSemanaImpressa(f) {
  return el('section', { class: classeDaFolha(f) },
    topo(f.loja, f.titulo, f.periodo),
    el('table', { class: 'quadro' },
      el('colgroup', {}, el('col', { class: 'col-pessoa' }), ...f.colunas.map(() => el('col')), el('col', { class: 'col-ciente' })),
      el('thead', {},
        el('tr', {}, el('th', { scope: 'col' }, el('span', { class: 'rotulo' }, 'Pessoa')),
          ...f.colunas.map((c) => el('th', { scope: 'col' },
            el('span', { class: 'dia' }, c.dia), el('span', { class: 'data' }, c.data), c.feriado && el('span', { class: 'feriado' }, 'FERIADO'))),
          el('th', { scope: 'col' }, el('span', { class: 'rotulo' }, 'Ciente')))),
      ...f.linhas.map(linhaDaPessoa),
      el('tbody', { class: 'totais' },
        linhaDoTotal('Trabalhando', f.trabalhando, 'num'), linhaDoTotal('Abre', f.abre), linhaDoTotal('Fecha', f.fecha))),
    pe(el('div', { class: 'linha1' },
        el('div', { class: 'resp' }, el('span', {}, 'Responsável:'), el('span', { class: 'traco' })), el('div', {}, f.rodape.vigencia)),
      el('div', { class: 'linha2' }, el('span', {}, f.rodape.aviso), el('span', {}, f.rodape.assinatura))));
}

function folhaDoContadorImpressa(c, classe = 'folha contador') {
  return el('section', { class: classe },
    topo(c.loja, c.titulo),
    el('div', { class: 'colunas' }, partesDaFolhaDoContador(c).map((p) => el('section', {},
      el('h3', {}, p.titulo),
      p.linhas.length > 0 && el('ul', {}, p.linhas.map((t) => el('li', {}, t))),
      Array.from({ length: p.emBranco }, () => el('div', { class: 'pauta' }))))),
    pe(el('div', { class: 'linha2' }, el('span', {}, c.rodape.aviso), el('span', {}, c.rodape.assinatura))));
}

/** Um nó solto com as quatro semanas (e, se pedido, a folha do contador); quem chama o põe na página.
 * Com `rascunho` (`{ erros, avisos }`): contador, conferência e as quatro semanas, nessa ordem, todas marcadas. */
export function montarImpressao(dados, { comFolhaDoContador, rascunho = null }, config = CONFIG) {
  const { loja, equipe, opcoes, jornadas } = dados;
  const marcar = rascunho ? comoRascunho : (f) => f;
  const semanas = Array.from({ length: config.limites.semanas }, (_, s) =>
    folhaDaSemanaImpressa(marcar(folhaDaSemana(loja.nome || 'Loja', montarSemana({ loja, equipe, opcoes, jornadas }, dados.escala.turnos, s, config), s, config))));
  if (rascunho) {
    return el('div', { id: 'impressao' }, folhaDoContadorImpressa(marcar(folhaDoContador(dados, config))),
      ...folhasDaConferencia(dados, rascunho, config).map((f) => folhaDoContadorImpressa(marcar(f), 'folha contador conferencia')), ...semanas);
  }
  return el('div', { id: 'impressao' }, ...semanas, comFolhaDoContador === true && folhaDoContadorImpressa(folhaDoContador(dados, config)));
}
