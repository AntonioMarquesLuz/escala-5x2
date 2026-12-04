import { CONFIG } from '../config.js';
import { ROTULOS } from '../motor/apresentacao.js';

const umaLinha = (s) => s.replace(/[\r\n\t]+/g, ' ');

/** Texto simples da semana para compartilhar. */
export function textoDaSemana(nomeDaLoja, modelo, semana, config = CONFIG) {
  const { periodo, dias } = modelo;
  const blocos = [`Escala · ${umaLinha(nomeDaLoja)}\nSemana ${semana + 1} · ${periodo.inicio} a ${periodo.fim}`];
  for (const d of dias) {
    const linhas = d.linhas.map((l) => {
      const o = l.tipo === 'trabalho' ? (l.almoco ? `${l.horario}, ${l.almoco}` : l.horario) : ROTULOS[l.tipo];
      return `${umaLinha(l.nome)}: ${o}`;
    });
    blocos.push([`${d.longo}, ${d.data}${d.feriado ? ' (feriado)' : ''}`, ...linhas].join('\n'));
  }
  blocos.push(config.textos.fechoWhatsapp);
  return blocos.join('\n\n');
}
