import { CONFIG } from '../config.js';
import { medirTurno, tocaNoite } from './tempo.js';
import { calcularCobertura } from './cobertura.js';
import { limiteSemanalMin, cargaEfetivaMin, tetoDiarioMin } from './limites.js';
import { feriadosDoPeriodo, dataDoDia } from './calendario.js';
import { folgasDaPessoa } from './folgas.js';
import { folgasDoCicloNaSemana } from './fixos.js';
import { jornadaNaSemana } from './jornadas.js';

// Escrita a partir da tabela da §7.2, sem nada do gerador. A ordem das chaves desempata a lista final.
const NIVEIS = {
  'repouso-semanal': 'erro', 'limite-semanal': 'erro', 'limite-diario': 'erro', 'descanso-11h': 'erro',
  'intervalo-obrigatorio': 'erro', 'seis-horas-seguidas': 'erro', 'domingo-comercio': 'erro', 'noite-proibida': 'erro',
  'dias-seguidos': 'erro', 'dia-indisponivel': 'erro', 'plantao-12h': 'erro', 'descanso-36h': 'erro',
  'falta-cobertura': 'aviso', 'acima-da-carga': 'aviso', 'feriado': 'aviso',
  'folga-preferida': 'info', 'carga-nao-preenchida': 'info', 'sem-turno-sem-descanso': 'info', 'pausa-15': 'info',
};
const REGRAS = Object.keys(NIVEIS), ORDEM_DO_NIVEL = ['erro', 'aviso', 'info'];

const inicioAbs = (t) => t.dia * 1440 + t.inicio;
const fimAbs = (t) => t.dia * 1440 + t.fim;

function conferirPessoa(p, turnos, entradas, config, achar) {
  const { opcoes } = entradas;
  const { semanas, descansoMin, almocoMin, almocoMaxMin, seguidasMaxMin, pausaAcimaDeMin,
          folgasNaSemana, domingosSeguidosMax, plantaoMin, descanso12x36Min } = config.limites;
  const { intervaloPelaHoraConvertida, maxDiasSeguidos } = config.leituras;
  const nDias = semanas * 7, semanaDe = (dia) => Math.floor(dia / 7);
  const noDia = (regra, dia, dados = {}) => achar(regra, semanaDe(dia), dia, p.id, dados);
  const naSemana = (regra, semana, dados) => achar(regra, semana, null, p.id, dados);
  // 12x36: plantão e descanso de 36 h no lugar do limite do dia, da semana, das folgas e do domingo.
  const jornadas = Array.from({ length: semanas }, (_, s) => jornadaNaSemana(entradas, p, s).jornada);
  const doze = jornadas.map((j) => j.tipo === '12x36'), indenizado = jornadas.map((j, s) => doze[s] && j.indenizado);
  const deDoze = (t) => doze[semanaDe(t.dia)];

  // Trabalho em sétimos; o turno pertence ao dia e à semana em que começa.
  const porDia = new Array(nDias).fill(0);
  for (const t of turnos) porDia[t.dia] += medirTurno(t, config).setimos;
  porDia.forEach((trabalho, dia) => {
    if (doze[semanaDe(dia)]) return;
    const tetoMin = tetoDiarioMin(p, entradas, semanaDe(dia), config);
    if (trabalho > tetoMin * 7) noDia('limite-diario', dia, { trabalhoSetimos: trabalho, tetoMin });
  });
  const folgas = folgasDaPessoa(turnos, p, config);
  for (const t of turnos) {
    if (deDoze(t) && t.fim - t.inicio > plantaoMin) noDia('plantao-12h', t.dia, { relogioMin: t.fim - t.inicio });
  }
  for (let s = 0; s < semanas; s++) {
    if (doze[s]) continue;
    const trabalho = porDia.slice(7 * s, 7 * s + 7).reduce((a, b) => a + b, 0);
    const limiteMin = limiteSemanalMin(opcoes.primeiraSemana, s, config), cargaMin = cargaEfetivaMin(p, entradas, s, config);
    if (folgas.folgasPorSemana[s] < folgasNaSemana) naSemana('repouso-semanal', s, { folgas: folgas.folgasPorSemana[s] });
    if (trabalho > limiteMin * 7) naSemana('limite-semanal', s, { trabalhoSetimos: trabalho, limiteMin });
    else if (trabalho > cargaMin * 7) naSemana('acima-da-carga', s, { trabalhoSetimos: trabalho, cargaEfetivaMin: cargaMin });
    if (trabalho < cargaMin * 7) naSemana('carga-nao-preenchida', s, { trabalhoSetimos: trabalho, cargaMin });
  }

  // Descanso entre jornadas: do fim mais tardio entre os turnos anteriores ao começo do turno.
  // Entre dois plantões do 12x36 o mínimo é 36 h; na virada entre 5x2 e 12x36 vale o de 11 h.
  let anterior = null;
  for (const t of turnos) {
    const livre = anterior ? inicioAbs(t) - fimAbs(anterior) : Infinity;
    if (anterior && deDoze(t) && deDoze(anterior)) {
      if (livre < descanso12x36Min) noDia('descanso-36h', t.dia, { livreMin: Math.max(0, livre) });
    } else if (livre < descansoMin) noDia('descanso-11h', t.dia, { livreMin: Math.max(0, livre) });
    if (!anterior || fimAbs(t) > fimAbs(anterior)) anterior = t;
  }

  // Intervalo, 6h seguidas e pausa de 15: medidos pela hora convertida ou, com a leitura desligada, pelo relógio.
  const medida = (m) => (intervaloPelaHoraConvertida ? m.setimos : m.relogioMin * 7);
  const seisHoras = seguidasMaxMin * 7, quatroHoras = pausaAcimaDeMin * 7;
  for (const t of turnos) {
    if (indenizado[semanaDe(t.dia)]) continue;
    const m = medirTurno(t, config), total = medida(m);
    if (!t.intervalo) {
      if (total > seisHoras) noDia('intervalo-obrigatorio', t.dia, { motivo: 'sem-intervalo' });
      else if (total > quatroHoras) noDia('pausa-15', t.dia);
      continue;
    }
    const almoco = t.intervalo.fim - t.intervalo.inicio;
    // Até 6h, a lei pede só a pausa de 15 minutos: o intervalo vira tempo à disposição (Súmula 118 do TST).
    if (total <= seisHoras) noDia('intervalo-obrigatorio', t.dia, { motivo: 'jornada-curta' });
    if (total > seisHoras && almoco < almocoMin) noDia('intervalo-obrigatorio', t.dia, { motivo: 'curto' });
    if (total > seisHoras && almoco > almocoMaxMin) noDia('intervalo-obrigatorio', t.dia, { motivo: 'longo' });
    // No 12x36 o trecho seguido é medido pelo relógio: a hora noturna conta nas horas mostradas, não neste limite.
    const maiorTrecho = Math.max(...m.trechos.map(deDoze(t) ? (x) => x.relogioMin * 7 : medida));
    if (maiorTrecho > seisHoras) noDia('seis-horas-seguidas', t.dia, { trechoSetimos: maiorTrecho });
  }

  // Domingo no comércio: em cada sequência de domingosSeguidosMax + 1 domingos do período, ao menos um de folga.
  if (opcoes.domingoComercio) {
    const domingos = Array.from({ length: semanas }, (_, s) => 7 * s + 6), n = domingosSeguidosMax + 1;
    for (let i = 0; i + n <= domingos.length; i++) {
      const seguidos = domingos.slice(i, i + n);
      if (seguidos.some((d) => doze[semanaDe(d)])) continue;
      if (!seguidos.some((d) => folgas.conta[d])) noDia('domingo-comercio', seguidos[n - 1]);
    }
  }

  if (p.naoTrabalhaNoite) for (const t of turnos) if (tocaNoite(t, config)) noDia('noite-proibida', t.dia);

  // Dias seguidos: dias em que começa turno; o erro cai no primeiro dia acima do limite.
  if (maxDiasSeguidos > 0) {
    const trabalha = new Set(turnos.map((t) => t.dia));
    for (let d = 0; d < nDias; d++) {
      if (!trabalha.has(d) || trabalha.has(d - 1) || doze[semanaDe(d)]) continue;
      let fim = d;
      while (fim + 1 < nDias && trabalha.has(fim + 1)) fim++;
      if (fim - d + 1 > maxDiasSeguidos) noDia('dias-seguidos', d + maxDiasSeguidos, { seguidos: fim - d + 1 });
    }
  }

  // Dia em que não pode: qualquer minuto de inicio a fim (intervalo incluído) no dia do calendário.
  // Depois do período (a segunda que um turno do último domingo invade) o achado fica no dia do turno e diz para onde ele passa.
  const indisponiveis = new Map();
  for (const t of turnos) {
    for (let d = Math.floor(inicioAbs(t) / 1440); d <= Math.floor((fimAbs(t) - 1) / 1440); d++) {
      if (!p.naoPode.includes(d % 7)) continue;
      if (d < nDias) indisponiveis.set(d, {});
      else if (!indisponiveis.has(t.dia)) indisponiveis.set(t.dia, { passaPara: d % 7 });
    }
  }
  [...indisponiveis].sort((a, b) => a[0] - b[0]).forEach(([d, dados]) => noDia('dia-indisponivel', d, dados));

  if (p.folgaPreferida !== null) {
    for (let s = 0; s < semanas; s++) {
      const d = 7 * s + p.folgaPreferida;
      // Na semana de ciclo as folgas são as do ciclo: a preferida não vale.
      if (!doze[s] && !folgas.conta[d] && folgasDoCicloNaSemana(entradas, p, s) === null) noDia('folga-preferida', d);
    }
  }
  for (const { dia, horasLivresMin, faltouMin } of folgas.semDescanso) noDia('sem-turno-sem-descanso', dia, { horasLivresMin, faltouMin });
}

export function conferir(entradas, turnos, config = CONFIG) {
  const { loja, equipe, opcoes } = entradas;
  const pessoas = equipe.filter((p) => !p.foraDaEscala);
  const posicao = new Map(pessoas.map((p, i) => [p.id, i]));
  const considerados = turnos.filter((t) => posicao.has(t.pessoaId));
  const achados = [];
  const achar = (regra, semana, dia, pessoaId, dados) => achados.push({ nivel: NIVEIS[regra], regra, semana, dia, pessoaId, dados });

  for (const p of pessoas) {
    const meus = considerados.filter((t) => t.pessoaId === p.id).sort((a, b) => inicioAbs(a) - inicioAbs(b));
    conferirPessoa(p, meus, entradas, config, achar);
  }
  calcularCobertura(loja, considerados, config).dias.forEach(({ dia, faltas }) => {
    for (const { inicio, fim, faltam } of faltas) achar('falta-cobertura', Math.floor(dia / 7), dia, null, { inicio, fim, faltam });
  });
  for (const dia of feriadosDoPeriodo(opcoes.primeiraSemana, config)) {
    achar('feriado', Math.floor(dia / 7), dia, null, { data: dataDoDia(opcoes.primeiraSemana, dia) });
  }

  const chave = (a) => [ORDEM_DO_NIVEL.indexOf(a.nivel), a.semana, a.dia ?? -1,
    a.pessoaId === null ? -1 : posicao.get(a.pessoaId), REGRAS.indexOf(a.regra)];
  return achados.sort((a, b) => {
    const [x, y] = [chave(a), chave(b)];
    const i = x.findIndex((v, j) => v !== y[j]);
    return i === -1 ? 0 : x[i] - y[i];
  });
}
