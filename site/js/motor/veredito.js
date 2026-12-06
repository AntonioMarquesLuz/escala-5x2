import { CONFIG } from '../config.js';
import { formatarMinutos } from './tempo.js';

export function fraseDeDecisao(faltaMinPorSemana, config = CONFIG) {
  if (faltaMinPorSemana <= 0) return 'sua equipe cobre o horário';
  const min = Math.max(1, Math.round(faltaMinPorSemana));
  const { cargaMinH, meioPeriodoMaxMin, tempoIntegralH } = config.limites;
  const x = formatarMinutos(min);
  if (min < cargaMinH * 60) return `falta pequena: ${x} por semana`;
  if (min <= meioPeriodoMaxMin) return `faltam ${x} por semana: equivale a uma pessoa de meio período`;
  const n = Math.round(min / (tempoIntegralH * 6)) / 10;
  return `faltam ${x} por semana: equivale a ${String(n).replace('.', ',')} ${n >= 2 ? 'pessoas' : 'pessoa'} em tempo integral`;
}

// Minutos inteiros (a média das semanas pode dar 7,5): a falta sai da diferença, então os três números sempre fecham.
export function contaDaSemana({ pedidoMin, cobertoMin }, equipe) {
  const pede = Math.round(pedidoMin), cabe = Math.round(cobertoMin);
  return `A loja pede ${formatarMinutos(pede)} por semana; com ${equipe} ${equipe === 1 ? 'pessoa' : 'pessoas'} cabem ${formatarMinutos(cabe)}; faltam ${formatarMinutos(pede - cabe)}.`;
}
