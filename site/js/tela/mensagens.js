// Os textos de erro e de aviso das telas. Puro: sem DOM.
import { CONFIG } from '../config.js';
import { LONGOS, rotuloDoDia } from '../motor/calendario.js';
import { validarLoja } from '../dados/loja.js';
import { formatarMinutos, formatarTrabalho, hhmm } from '../motor/tempo.js';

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

// Os horários em que falta gente num dia, numa linha só; faixas que se encostam viram uma.
export function textoDaFaltaDoDia(faltas) {
  const faixas = [];
  for (const { inicio, fim } of [...faltas].sort((a, b) => a.inicio - b.inicio)) {
    const ultima = faixas[faixas.length - 1];
    if (ultima && ultima.fim >= inicio) ultima.fim = Math.max(ultima.fim, fim); else faixas.push({ inicio, fim });
  }
  const textos = faixas.map(({ inicio, fim }) => `${antes(inicio, 'das', 'da')} ${hora(inicio)} ${antes(fim, 'às', 'à')} ${hora(fim)}`);
  const lista = textos.length < 2 ? textos.join('') : `${textos.slice(0, -1).join(', ')} e ${textos[textos.length - 1]}`;
  return `Falta gente ${lista}`;
}

/** Erro do almoço fixo da jornada de horário fixo. */
export function textoDoAlmocoFixo(erro, config = CONFIG) {
  const { almocoMin, almocoMaxMin } = config.limites;
  return {
    'almoco-fora': 'O almoço precisa ficar entre a entrada e a saída',
    'almoco-curto': `O almoço precisa ter pelo menos ${formatarMinutos(almocoMin)}`,
    'almoco-longo': `Almoço de mais de ${formatarMinutos(almocoMaxMin)} não é aceito`,
  }[erro];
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
    'fim-antes-do-inicio': 'a saída precisa ser depois da entrada',
    'intervalo-fora-do-turno': 'o almoço precisa ficar dentro do turno e terminar depois de começar',
  }[erro];
}

// Sem "Horário diferente em cada dia", segunda a sexta são cópias: um erro só, não cinco.
export function textoDosErrosDaLoja(loja, config = CONFIG) {
  const iguais = (de, ate) => loja.almocos.slice(de, ate).every((a) => JSON.stringify(a) === JSON.stringify(loja.almocos[de]));
  // Almoço: com o mesmo almoço nos 7 dias não diz o dia; agrupado, só se segunda a sexta têm o mesmo almoço.
  const lugar = (dia, erro) => {
    const almoco = erro.startsWith('almoco');
    if (dia === null || (almoco && !loja.almocoPorDia && iguais(0, 7))) return '';
    return `${!loja.horarioPorDia && dia < 5 && (!almoco || iguais(0, 5)) ? 'Segunda a sexta' : LONGOS[dia]}: `;
  };
  return [...new Set(validarLoja(loja, config).map((e) => lugar(e.dia, e.erro) + textoDoErro(e.erro, config)))].join('; ');
}

export const textoDoArredondamento = (valor, grade = 30) =>
  `horário arredondado para ${hhmm(valor)}: a escala trabalha de ${grade === 30 ? 'meia em meia hora' : `${grade} em ${grade} minutos`}`;

const min = formatarMinutos, trab = formatarTrabalho;
const CORPO = {
  'repouso-semanal': ({ folgas }, { limites }) => `${folgas === 0 ? 'não tem folga' : `tem só ${folgas} ${folgas === 1 ? 'folga' : 'folgas'}`} na semana; o mínimo é ${limites.folgasNaSemana}`,
  'limite-semanal': (d) => `${trab(d.trabalhoSetimos)} de trabalho na semana; o limite é ${min(d.limiteMin)}`,
  'limite-diario': (d) => `${trab(d.trabalhoSetimos)} de trabalho no dia; o limite é ${min(d.tetoMin)}`,
  'descanso-11h': (d, { limites }) => `só ${min(d.livreMin)} de descanso antes deste turno; o mínimo é ${min(limites.descansoMin)}`,
  'intervalo-obrigatorio': (d, { limites }) => ({
    'sem-intervalo': `turno de mais de ${min(limites.seguidasMaxMin)} sem almoço; o almoço é obrigatório`,
    curto: `almoço com menos de ${min(limites.almocoMin)}; o mínimo é ${min(limites.almocoMin)}`,
    longo: `almoço com mais de ${min(limites.almocoMaxMin)}; o máximo é ${min(limites.almocoMaxMin)}`,
    'jornada-curta': `turno de até ${min(limites.seguidasMaxMin)} com almoço; nesse turno o almoço vira hora extra`,
  }[d.motivo]),
  'seis-horas-seguidas': (d, { limites }) => `${trab(d.trechoSetimos)} de trabalho seguido sem intervalo; o máximo é ${min(limites.seguidasMaxMin)}`,
  'domingo-comercio': (_, { limites }) => `${limites.domingosSeguidosMax + 1}º domingo seguido de trabalho; no comércio o máximo é ${limites.domingosSeguidosMax} seguidos`,
  'noite-proibida': (_, { limites }) => `turno entre ${hora(limites.noiteInicio)} e ${hora(limites.noiteFim)}, e a pessoa está marcada como “não trabalha à noite”`,
  'dias-seguidos': (d, { leituras }) => `${leituras.maxDiasSeguidos + 1}º dia seguido de trabalho, numa sequência de ${d.seguidos}; o máximo é ${leituras.maxDiasSeguidos} dias seguidos`,
  'dia-indisponivel': (d) => (d.passaPara === undefined ? 'trabalha num dia marcado como “não pode trabalhar”'
    : `o turno passa para ${LONGOS[d.passaPara].toLowerCase()}, dia marcado como “não pode trabalhar”`),
  'plantao-12h': (d, { limites }) => `plantão de ${min(d.relogioMin)} de relógio; no 12x36 o máximo é ${min(limites.plantaoMin)}`,
  'descanso-36h': (d, { limites }) => `só ${min(d.livreMin)} de descanso desde o plantão anterior; no 12x36 o mínimo é ${min(limites.descanso12x36Min)}`,
  'acima-da-carga': (d) => `${trab(d.trabalhoSetimos)} nesta semana, acima da carga de ${min(d.cargaEfetivaMin)}`,
  feriado: (_, { textos }) => textos.feriado,
  'falta-cobertura': textoDaFalta,
  'carga-nao-preenchida': (d) => `${trab(d.trabalhoSetimos)} de ${min(d.cargaMin)} nesta semana`,
  'folga-preferida': () => 'a folga preferida não foi atendida',
  'sem-turno-sem-descanso': (d) => `${min(d.horasLivresMin)} livres, faltou ${min(d.faltouMin)} para contar como folga`,
  'pausa-15': (_, { limites }) => `turno de mais de ${min(limites.pausaAcimaDeMin)} sem almoço; lembre da pausa de 15 minutos`,
};

export const corpoDoAchado = ({ regra, dados }, config = CONFIG) => CORPO[regra](dados, config);

// Erro diz a semana (a lista junta as quatro); aviso e informação só aparecem para a semana da tela.
export function textoDoAchado({ nivel, regra, semana, dia, pessoaId, dados }, entradas, config = CONFIG) {
  const nome = pessoaId !== null && (entradas.equipe.find((p) => p.id === pessoaId)?.nome || 'Pessoa sem nome');
  const rotulo = dia !== null && rotuloDoDia(entradas.opcoes.primeiraSemana, dia);
  const diaDaSemana = rotulo && rotulo.longo.toLowerCase();
  const inicio = nivel === 'erro'
    ? [`Semana ${semana + 1}`, rotulo && `${diaDaSemana} ${rotulo.data}`, nome].filter(Boolean).join(', ')
    : nome ? [nome, diaDaSemana].filter(Boolean).join(', ') : `${diaDaSemana}, ${rotulo.data}`;
  return `${inicio}: ${corpoDoAchado({ regra, dados }, config)}`;
}

/** A lista da conferência para o rascunho: os erros como na tela; os avisos com a semana, sem a falta de gente (a folha do contador já traz as horas que faltam). */
export function textosDaConferencia(achados, entradas, config = CONFIG) {
  return {
    erros: achados.filter((a) => a.nivel === 'erro').map((a) => textoDoAchado(a, entradas, config)),
    avisos: achados.filter((a) => a.nivel === 'aviso' && a.regra !== 'falta-cobertura')
      .map((a) => `Semana ${a.semana + 1}, ${textoDoAchado(a, entradas, config)}`),
  };
}

// Depois de salvar um ajuste que criou erro: o aviso ao lado da escala. Mostra os três primeiros; a conferência traz todos.
export function textoDosErrosNovos(novos, entradas, config = CONFIG) {
  const vistos = novos.slice(0, 3).map((a) => textoDoAchado(a, entradas, config));
  const resto = novos.length - vistos.length;
  const quantos = novos.length === 1 ? 'um erro' : `${novos.length} erros`;
  return `Ajuste salvo, mas a escala passou a ter ${quantos}: ${vistos.join('; ')}${resto > 0 ? `; e mais ${resto}` : ''}. Veja a conferência abaixo da escala.`;
}
