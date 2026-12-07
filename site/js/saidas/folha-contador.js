// Folha para o contador: horário, equipe, horas que faltam e as regras aplicadas. Módulo puro: sem DOM, não muda o que recebe.
import { CONFIG } from '../config.js';
import { montarSemana } from '../motor/apresentacao.js';
import { LONGOS, somarDias } from '../motor/calendario.js';
import { formatarMinutos as h, hhmm } from '../motor/tempo.js';
import { jornadaNaSemana } from '../motor/jornadas.js';
import { cargaEfetivaMin } from '../motor/limites.js';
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

function regrasAplicadas(opcoes, config, com12x36) {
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
    com12x36 && `12x36: plantão de até ${h(L.plantaoMin)} de relógio e ${h(L.descanso12x36Min)} de descanso entre plantões; intervalo de ${h(L.intervalo12x36Min)}, salvo se indenizado; trecho sem intervalo medido pelo relógio; não valem o limite diário e semanal, as ${L.folgasNaSemana} folgas, o domingo do comércio e os dias seguidos; exige acordo escrito (art. 59-A da CLT)`,
  ].filter(Boolean);
}

// Uma linha por jornada (na ordem da lista) usada por alguém na escala em alguma das semanas; quem troca no período conta nas duas.
// O máximo é o efetivo: com a convenção, a de 40 h vai a 42 h nas semanas antes da virada.
function jornadasEmUso(dados, config) {
  const na = dados.equipe.filter((p) => !p.foraDaEscala), semanas = Array.from({ length: config.limites.semanas }, (_, s) => s);
  return dados.jornadas.flatMap((j) => {
    const cargas = na.map((p) => semanas.filter((s) => jornadaNaSemana(dados, p, s).jornada.id === j.id)
      .map((s) => cargaEfetivaMin(p, dados, s, config))).filter((c) => c.length);
    if (!cargas.length) return [];
    if (j.tipo === '12x36') {
      const { plantaoMin, intervalo12x36Min } = config.limites;
      const intervalo = j.indenizado ? 'intervalo indenizado' : `intervalo de ${h(intervalo12x36Min)}`;
      return [`${j.nome} (12x36, das ${hhmm(j.entrada)} às ${hhmm(j.entrada + plantaoMin)}, ${intervalo}): ${pessoas(cargas.length)}`];
    }
    return [`${j.nome} (${j.tipo}, até ${h(Math.max(...cargas.flat()))} por semana): ${pessoas(cargas.length)}`];
  });
}

// Alguém na escala tem jornada 12x36 em alguma das semanas.
const usa12x36 = (dados, config) => dados.equipe.some((p) => !p.foraDaEscala && Array.from({ length: config.limites.semanas }, (_, s) => s)
  .some((s) => jornadaNaSemana(dados, p, s).jornada.tipo === '12x36'));

export function folhaDoContador(dados, config = CONFIG) {
  const { loja, equipe, opcoes, jornadas } = dados;
  const com12x36 = usa12x36(dados, config);
  const faltas = Array.from({ length: config.limites.semanas }, (_, s) => {
    const m = montarSemana({ loja, equipe, opcoes, jornadas }, dados.escala.turnos, s, config);
    return { semana: `Semana ${s + 1} · ${m.periodo.inicio} a ${m.periodo.fim}`, texto: m.resumo.frase };
  });
  return {
    titulo: 'Folha para o contador', loja: loja.nome || 'Loja', horario: horarioDaLoja(loja),
    jornadas: jornadasEmUso(dados, config),
    // cada regra a mais ocupa o lugar de pautas (as duas da hora noturna uma cada; a do 12x36, longa, duas): sem isso o rodapé impresso ia para outra página
    faltas, regras: regrasAplicadas(opcoes, config, com12x36), linhasEmBranco: (config.noturno ? 4 : 6) - (com12x36 ? 2 : 0), custo: config.textos.custoContador,
    rodape: { aviso: config.textos.avisoCurto, assinatura: ASSINATURA },
  };
}

export const MARCA_RASCUNHO = 'RASCUNHO — sem valor legal';
/** A folha (da semana ou do contador) marcada como rascunho no título e no pé. */
export const comoRascunho = (folha) => ({ ...folha, titulo: `${MARCA_RASCUNHO} · ${folha.titulo}`, rodape: { ...folha.rodape, aviso: MARCA_RASCUNHO } });

// shortcut: 12 itens de até ~200 letras cabem nas duas colunas; texto maior pede dividir pela altura medida
export const ITENS_POR_FOLHA_DA_CONFERENCIA = 12;

/** A lista da conferência em folhas no formato da do contador: erros, depois avisos, 12 itens por folha. */
export function folhasDaConferencia(dados, { erros, avisos }, config = CONFIG) {
  const itens = [...erros.map((t) => ['Erros da conferência', t]), ...avisos.map((t) => ['Avisos da conferência', t])];
  if (itens.length === 0) itens.push(['Erros da conferência', 'Nenhum erro nem aviso na conferência.']);
  const n = ITENS_POR_FOLHA_DA_CONFERENCIA, total = Math.ceil(itens.length / n);
  return Array.from({ length: total }, (_, f) => {
    const partes = [];
    for (const [titulo, t] of itens.slice(f * n, (f + 1) * n)) {
      if (partes.at(-1)?.titulo === titulo) partes.at(-1).linhas.push(t);
      else partes.push({ titulo, linhas: [t], emBranco: 0 });
    }
    return {
      titulo: total > 1 ? `Conferência da escala (${f + 1} de ${total})` : 'Conferência da escala',
      loja: dados.loja.nome || 'Loja', partes, rodape: { aviso: config.textos.avisoCurto, assinatura: ASSINATURA },
    };
  });
}

/** As partes da folha, na ordem em que aparecem; a impressão e a imagem desenham estas. A folha da conferência traz as suas. */
export const partesDaFolhaDoContador = (folha) => folha.partes ?? [
  { titulo: 'Horário da loja', linhas: folha.horario, emBranco: 0 },
  { titulo: 'Equipe', linhas: folha.jornadas, emBranco: 0 },
  { titulo: 'Horas que faltam por semana', linhas: [...folha.faltas.map((f) => `${f.semana}: ${f.texto}`), folha.custo], emBranco: 0 },
  { titulo: 'Regras que a ferramenta aplicou', linhas: folha.regras, emBranco: 0 },
  { titulo: 'Dúvidas', linhas: [], emBranco: folha.linhasEmBranco },
];
