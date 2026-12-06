import { CONFIG } from '../config.js';
import { ROTULOS } from '../motor/apresentacao.js';

const umaLinha = (s) => s.replace(/[\r\n\t]+/g, ' ');

/** Blocos de um dia: título em negrito + uma linha por pessoa. */
function blocoDoDia(d) {
  const linhas = d.linhas.map((l) => {
    const o = l.tipo === 'trabalho' ? (l.almoco ? `${l.horario}, ${l.almoco}` : l.horario) : ROTULOS[l.tipo];
    return `${umaLinha(l.nome)}: ${o}`;
  });
  return [`*${d.longo}, ${d.data}*${d.feriado ? ' (feriado)' : ''}`, ...linhas].join('\n');
}

/** Texto simples das 4 semanas (modelos de montarSemana, em ordem) para compartilhar. */
export function textoDasSemanas(nomeDaLoja, modelos, config = CONFIG) {
  const blocos = [`📅 *Escala · ${umaLinha(nomeDaLoja)}*\n${modelos[0].periodo.inicioCompleto} a ${modelos.at(-1).periodo.fimCompleto}`];
  modelos.forEach(({ periodo, dias }, s) => {
    blocos.push(`*SEMANA ${s + 1}* · ${periodo.inicio} a ${periodo.fim}`, ...dias.map(blocoDoDia));
  });
  blocos.push(config.textos.fechoWhatsapp);
  return blocos.join('\n\n');
}

// Temporário: a Task 5 troca o uso em passo-escala.js e remove isto.
export const textoDaSemana = (nomeDaLoja, modelo, semana, config = CONFIG) =>
  textoDasSemanas(nomeDaLoja, [modelo], config).replace('SEMANA 1', `SEMANA ${semana + 1}`);
