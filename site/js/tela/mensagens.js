// Os textos de erro e de aviso das telas. Puro: sem DOM.
import { CONFIG } from '../config.js';
import { formatarMinutos, hhmm } from '../motor/tempo.js';

const hora = (min) => {
  const m = ((min % 1440) + 1440) % 1440;
  return m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
};
// "da 1h", "às 5h": o artigo concorda com a hora
const antes = (min, de, de1) => (Math.floor((((min % 1440) + 1440) % 1440) / 60) <= 1 ? de1 : de);

export function textoDaFalta({ inicio, fim, faltam }) {
  const quem = faltam === 1 ? 'Falta 1 pessoa' : `Faltam ${faltam} pessoas`;
  return `${quem} ${antes(inicio, 'das', 'da')} ${hora(inicio)} ${antes(fim, 'às', 'à')} ${hora(fim)}`;
}

export function textoDoErro(erro, config = CONFIG) {
  const { almocoMin, almocoMaxMin, equipeMax } = config.limites;
  return {
    'nenhum-dia-aberto': 'a loja precisa abrir em pelo menos um dia',
    'fecha-antes-de-abrir': 'o fechamento precisa ser depois da abertura',
    'invade-o-dia-seguinte': 'o fechamento depois da meia-noite precisa acontecer antes da abertura do dia seguinte',
    'pico-fora-do-horario': 'a faixa de pico precisa ficar dentro do horário do dia',
    'almoco-curto': `o fechamento para o almoço precisa ter pelo menos ${formatarMinutos(almocoMin)}`,
    'almoco-longo': `fechamento de mais de ${formatarMinutos(almocoMaxMin)} não é aceito: a CLT pede acordo escrito para intervalo maior`,
    'noturno-em-breve': config.textos.noturnoEmBreve,
    'equipe-acima-do-limite': `a equipe pode ter no máximo ${equipeMax} pessoas`,
  }[erro];
}

export const textoDoArredondamento = (valor) => `horário arredondado para ${hhmm(valor)}: a escala trabalha de meia em meia hora`;
