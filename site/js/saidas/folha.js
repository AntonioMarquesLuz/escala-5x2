// Medidas e divisão em partes da folha impressa por imagem. Módulo puro: sem DOM nem canvas.
import { CONFIG } from '../config.js';
import { ROTULOS } from '../motor/apresentacao.js';

/** @typedef {{ titulo: string, loja: string, periodo: string,
 *    parte: { n: number, de: number } | null,
 *    colunas: { rotulo: string, feriado: boolean }[],
 *    linhas: { nome: string, funcao: string, celulas: string[][], noturno: string | null }[],
 *    trabalhando: number[], abre: string[], fecha: string[],
 *    rodape: { responsavel: string, vigencia: string, aviso: string, assinatura: string } }} Folha */

// A4 deitado a 200 pontos por polegada; 10 mm de margem; 8 pt = 22,2 px, então 23 px é o piso.
// 23 e não 24: a 24 px a linha do almoço mais larga (260,9 px) passa da coluna do dia (252,1 px) e sai cortada.
export const LARGURA = 2339, ALTURA = 1654, MARGEM = 79, FONTE_MIN_PX = 23;
export const ASSINATURA = 'Taina Estenio — Gestão, Comunicação & Vendas';

// Alturas em pontos da imagem. O desenho (imagem-escala.js) usa exatamente estas.
export const H = {
  cabecalho: 100, // logo (79) ao lado de loja e período
  espaco: 16,
  cabecalhoTabela: 64, // dia e data; "feriado" na segunda linha
  pessoa: 68, // duas linhas de texto por célula
  noturno: 32, // linha extra de hora noturna
  resumo: 44, // "Trabalhando"
  lista: 64, // "Abre" e "Fecha": nomes em até duas linhas
  rodape: 94, // responsável e vigência, aviso, assinatura
};
const FIXO = H.cabecalho + H.espaco + H.cabecalhoTabela + H.resumo + 2 * H.lista + H.espaco + H.rodape;
const DISPONIVEL = ALTURA - 2 * MARGEM;

export const alturaDaLinha = (linha) => H.pessoa + (linha.noturno ? H.noturno : 0);

/** @param {Folha} folha */
export function alturaDaFolha(folha) {
  return FIXO + folha.linhas.reduce((soma, l) => soma + alturaDaLinha(l), 0);
}

/** Pessoas que cabem numa imagem: com a linha de hora noturna, se alguém a tem. */
export function linhasPorParte(folha) {
  const noturna = folha.linhas.some((l) => l.noturno);
  return Math.floor((DISPONIVEL - FIXO) / (H.pessoa + (noturna ? H.noturno : 0)));
}

/** @param {Folha} folha @returns {Folha[]} */
export function partirEmPartes(folha) {
  const grupos = [[]];
  let altura = FIXO;
  for (const linha of folha.linhas) {
    const h = alturaDaLinha(linha);
    if (grupos.at(-1).length && altura + h > DISPONIVEL) { grupos.push([]); altura = FIXO; }
    grupos.at(-1).push(linha);
    altura += h;
  }
  if (grupos.length === 1) return [{ ...folha, parte: null, linhas: grupos[0] }];
  return grupos.map((linhas, i) => ({ ...folha, parte: { n: i + 1, de: grupos.length }, linhas }));
}

/** Folha da semana a partir do modelo da tela. @returns {Folha} */
export function folhaDaSemana(nomeDaLoja, modelo, semana, config = CONFIG) {
  const { periodo, dias } = modelo;
  const juntar = (nomes) => (nomes.length ? nomes.join(', ') : '—');
  return {
    titulo: 'Escala semanal', loja: nomeDaLoja, periodo: `Semana ${semana + 1} · ${periodo.inicio} a ${periodo.fim}`, parte: null,
    colunas: dias.map((d) => ({ rotulo: `${d.curto} ${d.data}`, feriado: d.feriado })),
    linhas: modelo.pessoas.map((p, i) => ({
      nome: p.nome, funcao: dias[0].linhas[i].funcao, noturno: p.linhaNoturna,
      celulas: dias.map((d) => {
        const l = d.linhas[i];
        return l.tipo === 'trabalho' ? (l.almoco ? [l.horario, l.almoco] : [l.horario]) : [ROTULOS[l.tipo]];
      }),
    })),
    trabalhando: dias.map((d) => d.trabalhando), abre: dias.map((d) => juntar(d.abre)), fecha: dias.map((d) => juntar(d.fecha)),
    rodape: {
      responsavel: '', vigencia: `Vigência: ${periodo.inicioCompleto} a ${periodo.fimCompleto}`,
      aviso: config.textos.avisoCurto, assinatura: ASSINATURA,
    },
  };
}
