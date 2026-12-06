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

export const contaDaSemana = ({ pedidoMin, cobertoMin, faltaMin }, equipe) =>
  `A loja pede ${formatarMinutos(pedidoMin)} por semana; com ${equipe} ${equipe === 1 ? 'pessoa' : 'pessoas'} cabem ${formatarMinutos(cobertoMin)}; faltam ${formatarMinutos(faltaMin)}.`;
