// Folha para o contador: horário, equipe, horas que faltam e as regras aplicadas. Módulo puro: sem DOM, não muda o que recebe.
import { CONFIG } from '../config.js';
import { montarSemana } from '../motor/apresentacao.js';
import { LONGOS, somarDias } from '../motor/calendario.js';
import { formatarMinutos as h, hhmm } from '../motor/tempo.js';
import { ASSINATURA } from './folha.js';

const pessoas = (n) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
const dataBr = (iso) => iso.split('-').reverse().join('/');

const horas = (d) => (d.abre === 0 && d.fecha === 1440 ? 'aberta 24 horas'
  : `${hhmm(d.abre)} às ${hhmm(d.fecha)}${d.fecha >= 1440 ? ' (dia seguinte)' : ''}`);

function horarioDaLoja(loja) {
  const almoco = (i) => { const f = loja.almocos[i].fechaAlmoco; return f ? `das ${hhmm(f.inicio)} às ${hhmm(f.fim)}` : ''; };
  // o mesmo fechamento em todos os dias abertos vai numa linha só; senão, na linha de cada dia
  const abertos = [...loja.dias.keys()].filter((i) => loja.dias[i].aberto);
  const iguais = abertos.every((i) => almoco(i) === almoco(abertos[0]));
  const dias = loja.dias.map((d, i) => (d.aberto
    ? `${LONGOS[i]}: ${horas(d)}, ${pessoas(d.pessoas)} ao mesmo tempo`
      + d.picos.map((p) => `; das ${hhmm(p.inicio)} às ${hhmm(p.fim)}, ${pessoas(p.pessoas)}`).join('')
      + (!iguais && almoco(i) ? `; fecha para o almoço ${almoco(i)}` : '')
    : `${LONGOS[i]}: fechada`));
  if (iguais && abertos.length > 0 && almoco(abertos[0])) dias.push(`Fecha para o almoço ${almoco(abertos[0])}`);
  return dias;
}

function regrasAplicadas(opcoes, config) {
  const L = config.limites, { leituras } = config;
  const noite = `entre ${hhmm(L.noiteInicio)} e ${hhmm(L.noiteFim)}`;
  const folga = leituras.descansoFolgaHoras * 60;
  return [
    `Repouso semanal: ${L.folgasNaSemana} dias por semana (segunda a domingo); não precisam ser seguidos`,
    `Limite semanal: ${h(L.semanalMin)} até ${dataBr(somarDias(L.viradaDoLimite, -1))}; ${h(L.semanalDepoisMin)} a partir de ${dataBr(L.viradaDoLimite)}`,
    `Limite diário: ${h(L.diarioMin)} de trabalho`,
    opcoes.convencao && `Acima de ${h(L.diarioMin)} por dia: até ${h(L.diarioConvencaoMin)}, com a opção de convenção coletiva ligada e só enquanto valer o limite de ${h(L.semanalMin)}`,
    `Descanso entre jornadas: ${h(L.descansoMin)} seguidas`,
    `Almoço: obrigatório em jornada acima de ${h(L.seguidasMaxMin)}; de ${h(L.almocoMin)} a ${h(L.almocoMaxMin)}; não conta como trabalho`,
    `Trabalho seguido sem intervalo: no máximo ${h(L.seguidasMaxMin)}`,
    `Pausa de 15 minutos: em jornada acima de ${h(L.pausaAcimaDeMin)} e até ${h(L.seguidasMaxMin)}; aparece como lembrete no dia, não entra no cálculo de cobertura`,
    opcoes.domingoComercio && `Domingo no comércio: ninguém trabalha mais de ${L.domingosSeguidosMax} domingos seguidos`,
    config.noturno && `Hora noturna: ${noite}, cada 52min30s de relógio contam como 1 hora de trabalho`,
    config.noturno && `Menor de 18 anos: não trabalha ${noite}; aplicado a quem está marcado como "não trabalha à noite"`,
    `Descanso em volta da folga: um dia sem trabalho só conta como folga se houver ${h(L.descansoMin + folga)} livres em volta dele (${h(L.descansoMin)} + ${h(folga)}); dois dias seguidos, ${h(L.descansoMin + 2 * folga)}`,
    `Dias seguidos de trabalho: no máximo ${leituras.maxDiasSeguidos}`,
    'Salário: não pode ser reduzido',
  ].filter(Boolean);
}

export function folhaDoContador(dados, config = CONFIG) {
  const { loja, equipe, opcoes } = dados;
  const faltas = Array.from({ length: config.limites.semanas }, (_, s) => {
    const m = montarSemana({ loja, equipe, opcoes }, dados.escala.turnos, s, config);
    return { semana: `Semana ${s + 1} · ${m.periodo.inicio} a ${m.periodo.fim}`, texto: m.resumo.frase };
  });
  return {
    titulo: 'Folha para o contador', loja: loja.nome || 'Loja', horario: horarioDaLoja(loja),
    equipe: `${pessoas(equipe.filter((p) => !p.foraDaEscala).length)} na escala`,
    // as duas regras da hora noturna ocupam o lugar de duas pautas: com seis, o rodapé impresso ia para outra página
    faltas, regras: regrasAplicadas(opcoes, config), linhasEmBranco: config.noturno ? 4 : 6, custo: config.textos.custoContador,
    rodape: { aviso: config.textos.avisoCurto, assinatura: ASSINATURA },
  };
}

/** As partes da folha, na ordem em que aparecem; a impressão e a imagem desenham estas. */
export const partesDaFolhaDoContador = (folha) => [
  { titulo: 'Horário da loja', linhas: folha.horario, emBranco: 0 },
  { titulo: 'Equipe', linhas: [folha.equipe], emBranco: 0 },
  { titulo: 'Horas que faltam por semana', linhas: [...folha.faltas.map((f) => `${f.semana}: ${f.texto}`), folha.custo], emBranco: 0 },
  { titulo: 'Regras que a ferramenta aplicou', linhas: folha.regras, emBranco: 0 },
  { titulo: 'Dúvidas', linhas: [], emBranco: folha.linhasEmBranco },
];
