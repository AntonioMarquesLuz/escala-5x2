// Folha de amostra para os testes das medidas e da divisão em partes.
const NOMES = ['Ana Paula', 'Bruno', 'Camila', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Hugo', 'Isabela', 'João Pedro',
  'Karina', 'Leandro', 'Mariana', 'Nelson', 'Olívia', 'Paulo', 'Quitéria', 'Rafael', 'Sandra', 'Tiago',
  'Úrsula', 'Vitor', 'Wanda', 'Xavier', 'Yasmin', 'Zélia', 'Alice', 'Breno', 'Clara', 'Davi'];
const DIAS = [['SEG', '07/12'], ['TER', '08/12'], ['QUA', '09/12'], ['QUI', '10/12'], ['SEX', '11/12'], ['SÁB', '12/12'], ['DOM', '13/12']];
const SOBRENOMES = ' de Albuquerque Cavalcanti Monteiro Vasconcelos Figueiredo';

/** @returns {import('../../site/js/saidas/folha.js').Folha} */
export function amostra(pessoas, { noturno = false, nomesLongos = false, lojaLonga = false } = {}) {
  const linhas = Array.from({ length: pessoas }, (_, i) => ({
    nome: (NOMES[i % NOMES.length] + (nomesLongos ? SOBRENOMES : '')).slice(0, nomesLongos ? 60 : undefined)
      + (i >= NOMES.length ? ' ' + (Math.floor(i / NOMES.length) + 1) : ''),
    funcao: i % 3 === 0 ? 'Caixa' : 'Atendente',
    // 5x2: duas folgas por pessoa, em dias que giram com o índice
    celulas: DIAS.map((_, d) => ((((d - i) % 7) + 7) % 7 < 2 ? ['Folga'] : [i % 2 ? '10:00–19:00' : '08:00–17:00', i % 2 ? 'almoço 13:00–14:00' : 'almoço 12:00–13:00'])),
    noturno: noturno ? 'Hora noturna: 15h diurnas + 20h noturnas × 8/7 = 37h51min26s de trabalho' : null,
  }));
  const trabalhando = DIAS.map((_, d) => linhas.filter((l) => l.celulas[d].length > 1).length);
  const primeiro = (d) => linhas.find((l) => l.celulas[d].length > 1)?.nome ?? '—';
  const ultimo = (d) => linhas.findLast((l) => l.celulas[d].length > 1)?.nome ?? '—';
  return {
    titulo: 'Escala da semana 1',
    loja: lojaLonga ? 'Supermercado e Padaria Nossa Senhora das Graças do Bairro Alto'.slice(0, 60).trim() : 'Loja Centro (amostra)',
    periodo: '07/12 a 13/12/2026',
    parte: null,
    colunas: DIAS.map(([dia, data], d) => ({ dia, data, feriado: d === 2 })),
    linhas,
    trabalhando,
    abre: DIAS.map((_, d) => primeiro(d)),
    fecha: DIAS.map((_, d) => ultimo(d)),
    rodape: {
      responsavel: '', vigencia: 'Vigência: 07/12/2026 a 03/01/2027',
      aviso: 'Guia: confirme com o contador e o sindicato.',
      assinatura: 'Taina Estenio — Gestão, Comunicação & Vendas · gerada em 03/12/2026',
    },
  };
}
