// Regras da §7.2 na versão do gerador, escritas sem olhar a conferência: o gerador só põe
// um turno que passa por aqui, e é mais rígido que ela onde a leitura deixa dúvida.
import { medirTurno, tocaNoite } from '../tempo.js';
import { cargaEfetivaMin, tetoDiarioMin } from '../limites.js';
import { demandaDoDia } from '../cobertura.js';

function diaDeFuncionamento(loja, diaSemana, config) {
  const ds = loja.dias[diaSemana];
  if (!ds.aberto) return { aberto: false };
  const { seguidasMaxMin: seg, turnoMinimoMin } = config.limites;
  const { fechaAlmoco: a, almocoRevezamento: revezamento } = loja.almocos[diaSemana];
  const fechamento = a && ds.abre <= a.inicio && a.fim <= ds.fecha ? { inicio: a.inicio, fim: a.fim } : null;
  const trechos = demandaDoDia(loja, diaSemana);
  const vao = ds.fecha - ds.abre;
  const trabalhavelMin = vao - (fechamento ? fechamento.fim - fechamento.inicio : 0);
  const prefD = new Int32Array(vao + 1);
  const pedidoPorMinuto = new Int32Array(vao);
  for (const t of trechos) for (let m = t.inicio; m < t.fim; m++) pedidoPorMinuto[m - ds.abre] = t.pessoas;
  for (let k = 0; k < vao; k++) prefD[k + 1] = prefD[k] + pedidoPorMinuto[k];
  return {
    aberto: true, abre: ds.abre, fecha: ds.fecha, fechamento, revezamento, trechos, prefD,
    temNoite: tocaNoite({ inicio: ds.abre, fim: ds.fecha, intervalo: null }, config),
    pedidoMin: prefD[vao],
    minTrabMin: Math.min(turnoMinimoMin, trabalhavelMin),
    // Maior trabalho que um turno consegue no dia (estimativa para escolher os dias).
    trabalhavelMax: fechamento ? Math.min(trabalhavelMin, 2 * seg)
      : vao <= seg ? vao : Math.max(seg, Math.min(vao - revezamento, 2 * seg)),
  };
}

// Contexto comum ao gerador e à melhoria: dias de funcionamento, pedido e presença por minuto absoluto.
export function novoContexto(entradas, config) {
  const { loja, equipe, opcoes, jornadas } = entradas;
  const pessoas = equipe.filter((p) => !p.foraDaEscala);
  const nDias = config.limites.semanas * 7;
  const porDiaDaSemana = Array.from({ length: 7 }, (_, wd) => diaDeFuncionamento(loja, wd, config));
  const ctx = {
    config, loja, opcoes, jornadas, pessoas,
    dias: Array.from({ length: nDias }, (_, d) => porDiaDaSemana[d % 7]),
    estados: pessoas.map(() => novoEstado(config)),
    demanda: new Int16Array((nDias + 2) * 1440),
    presenca: new Int16Array((nDias + 2) * 1440),
    cobertoPronto: new Int32Array(nDias),   // minutos de pessoa do pedido do dia que os turnos prontos cobrem
    medidas: new Map(),   // medida de um candidato com hora noturna (turnos.js)
    turnos: [],
  };
  for (let d = 0; d < nDias; d++) {
    for (const t of ctx.dias[d].trechos ?? []) ctx.demanda.fill(t.pessoas, d * 1440 + t.inicio, d * 1440 + t.fim);
  }
  return ctx;
}

export function novoEstado(config) {
  const semanas = config.limites.semanas;
  return { ultimoFim: null, ultimoDia: -1, seq: 0, recebidas: new Array(semanas).fill(0),
           semana7: new Array(semanas).fill(0), turnos: [], semFolga: [] };
}

export function copiarEstado(est) {
  return { ...est, recebidas: est.recebidas.slice(), semana7: est.semana7.slice(), turnos: est.turnos.slice(),
           semFolga: est.semFolga.slice() };
}

// Folgas válidas de um intervalo (§7.5): primeiro os dias que levam cada semana a `folgasNaSemana`,
// depois a sobra nos primeiros dias. `recebidas` fica limitada a `folgasNaSemana`; `conta`: os dias de folga.
// A mesma distribuição está em motor/folgas.js, escrita à parte de propósito (o gerador não importa a conferência): mudou uma, muda a outra.
function distribuir(recebidas, dias, validas, folgas) {
  const r = recebidas.slice(), conta = new Set();
  for (const d of dias) {
    const s = Math.floor(d / 7);
    if (validas > 0 && r[s] < folgas) { r[s]++; conta.add(d); validas--; }
  }
  for (const d of dias) if (validas > 0 && !conta.has(d)) { conta.add(d); validas--; }
  return { recebidas: r, conta };
}

const diasEntre = (de, ate) => Array.from({ length: Math.max(0, ate - de - 1) }, (_, k) => de + 1 + k);

function validasDoIntervalo(est, dia, inicioAbs, config) {
  const dias = diasEntre(est.ultimoDia, dia);
  const h = config.leituras.descansoFolgaHoras;
  if (est.ultimoDia < 0 || h === 0) return { dias, validas: dias.length };
  const livre = inicioAbs - est.ultimoFim - config.limites.descansoMin;
  return { dias, validas: Math.min(dias.length, Math.max(0, Math.floor(livre / (h * 60)))) };
}

// Regra do comércio: com as folgas `conta` do intervalo, algum domingo dele sem folga fecha
// domingosSeguidosMax + 1 domingos seguidos sem folga (o do próprio dia incluído, se for domingo).
function domingosSemFolga(ctx, est, dia, dias, conta) {
  const n = ctx.config.limites.domingosSeguidosMax;
  const semFolga = (d) => d >= 0 && (est.semFolga.includes(d) || (dias.includes(d) && !conta.has(d)) || d === dia);
  const fins = [...dias, dia].filter((d) => d % 7 === 6);
  return fins.some((q) => {
    const seguidos = Array.from({ length: n + 1 }, (_, k) => q - 7 * k);
    return seguidos.some((d) => dias.includes(d)) && seguidos.every(semFolga);
  });
}

// Primeiro minuto (absoluto) em que o turno do dia pode começar: 11h depois do último turno e,
// entre eles, 24h a mais por folga de que as semanas precisam. As semanas anteriores ficam com
// suas folgas; a do dia ainda alcança com os dias sem turno que o plano deixa depois dele.
function inicioMinimoAbs(ctx, est, dia, livresDepois) {
  const { config, opcoes } = ctx;
  const { descansoMin, folgasNaSemana } = config.limites;
  const h = config.leituras.descansoFolgaHoras;
  const semana = Math.floor(dia / 7);
  const dias = diasEntre(est.ultimoDia, dia);
  const fecha = (r) => {
    for (let s = 0; s < semana; s++) if (r[s] < folgasNaSemana) return false;
    return r[semana] + livresDepois >= folgasNaSemana;
  };
  if (est.ultimoDia < 0) return fecha(distribuir(est.recebidas, dias, dias.length, folgasNaSemana).recebidas) ? -Infinity : Infinity;
  const base = est.ultimoFim + descansoMin;
  // Mais folgas válidas nunca tiram folga de um dia: vale a primeira quantidade que atende.
  for (let v = h === 0 ? dias.length : 0; v <= dias.length; v++) {
    const { recebidas, conta } = distribuir(est.recebidas, dias, v, folgasNaSemana);
    if (fecha(recebidas) && !(opcoes.domingoComercio && domingosSemFolga(ctx, est, dia, dias, conta))) return base + v * h * 60;
  }
  return Infinity;
}

// O que vale para a pessoa no dia, ou null se ela não pode ter turno nele.
// `livresDepois`: dias da semana depois deste em que o plano não a escala.
// `reservaMin`: trabalho mínimo dos dias que o plano ainda lhe dá na semana.
export function limitesDoDia(ctx, i, dia, livresDepois, reservaMin) {
  const { config, opcoes } = ctx;
  const pessoa = ctx.pessoas[i], est = ctx.estados[i], dd = ctx.dias[dia];
  const semana = Math.floor(dia / 7);
  if (!dd.aberto || pessoa.naoPode.includes(dia % 7)) return null;
  const max = config.leituras.maxDiasSeguidos;
  if (max > 0 && (est.ultimoDia === dia - 1 ? est.seq + 1 : 1) > max) return null;
  if (opcoes.domingoComercio && dia % 7 === 6) {
    const anteriores = Array.from({ length: config.limites.domingosSeguidosMax }, (_, k) => dia - 7 * (k + 1));
    if (anteriores.every((d) => d >= 0 && est.semFolga.includes(d))) return null;
  }
  const inicioMin = Math.max(dd.abre, inicioMinimoAbs(ctx, est, dia, livresDepois) - dia * 1440);
  // O dia em que a pessoa não pode vai da 0h às 24h (§7.5): o turno pode terminar à 0h dele, não depois.
  const fimMax = pessoa.naoPode.includes((dia + 1) % 7) ? Math.min(dd.fecha, 1440) : dd.fecha;
  const tetoMin = tetoDiarioMin(pessoa, ctx, semana, config);
  const sobra7 = cargaEfetivaMin(pessoa, ctx, semana, config) * 7 - est.semana7[semana];
  const minTrab7 = dd.minTrabMin * 7;
  const maxTrab7 = Math.min(tetoMin * 7, Math.max(sobra7 - reservaMin * 7, Math.min(sobra7, minTrab7)));
  if (maxTrab7 < minTrab7 || inicioMin + dd.minTrabMin > fimMax) return null;
  return { inicioMin, fimMax, maxTrab7, minTrabMin: dd.minTrabMin, tetoMin };
}

// Medida de um trecho para as regras do intervalo (leitura intervaloPelaHoraConvertida).
export const medida = (trecho, config) => (config.leituras.intervaloPelaHoraConvertida ? trecho.setimos : trecho.relogioMin * 7);

// Conferência completa de um turno concreto antes de entrar na escala.
export function turnoAceito(ctx, i, dia, turno, lim) {
  const { config } = ctx;
  const { gradeMin, gradeNoiteMin, seguidasMaxMin, almocoMin, almocoMaxMin } = config.limites;
  const pessoa = ctx.pessoas[i], dd = ctx.dias[dia];
  const { inicio, fim, intervalo } = turno;
  const m = medirTurno(turno, config);
  const naGrade = (x) => x % gradeMin === 0, noQuarto = (x) => x % gradeNoiteMin === 0;
  const saidaQuebrada = m.setimos === lim.tetoMin * 7 && !naGrade(lim.tetoMin) && !tocaNoite(turno, config);
  // Turno com hora noturna: uma das pontas (nunca as duas) pode cair no quarto de hora (§7.4).
  const umQuarto = config.noturno && m.reduzidosMin > 0 && noQuarto(inicio) && noQuarto(fim) && (naGrade(inicio) || naGrade(fim));
  if (!(naGrade(inicio) && (naGrade(fim) || saidaQuebrada)) && !umQuarto) return false;
  if (intervalo && !(naGrade(intervalo.inicio) && naGrade(intervalo.fim))) return false;
  if (inicio < lim.inicioMin || inicio < dd.abre || inicio >= 1440 || fim > lim.fimMax || fim > dd.fecha) return false;
  if (m.setimos > lim.maxTrab7 || m.relogioMin < lim.minTrabMin) return false;
  const seis7 = seguidasMaxMin * 7;
  if (!intervalo) {
    if (medida(m, config) > seis7) return false;
  } else {
    if (!(inicio < intervalo.inicio && intervalo.inicio < intervalo.fim && intervalo.fim < fim)) return false;
    if (m.trechos.some((t) => medida(t, config) > seis7)) return false;
    // Até 6h de trabalho, intervalo é tempo à disposição (Súmula 118 do TST): o turno fica sem ele.
    if (medida(m, config) <= seis7) return false;
    const duracao = intervalo.fim - intervalo.inicio;
    if (duracao < almocoMin || duracao > almocoMaxMin) return false;
    if (duracao !== dd.revezamento && !(dd.fechamento && intervalo.inicio === dd.fechamento.inicio && intervalo.fim === dd.fechamento.fim)) return false;
  }
  const fc = dd.fechamento;
  if (fc) {
    if (m.trechos.some((t) => t.inicio < fc.fim && t.fim > fc.inicio)) return false;
    if (inicio < fc.inicio && fim > fc.fim && !(intervalo && intervalo.inicio === fc.inicio && intervalo.fim === fc.fim)) return false;
  }
  for (let d = dia; d <= Math.floor((dia * 1440 + fim - 1) / 1440); d++) {
    if (pessoa.naoPode.includes(d % 7)) return false;
  }
  if (pessoa.naoTrabalhaNoite && tocaNoite(turno, config)) return false;
  return true;
}

export function registrar(ctx, i, dia, turno, setimos) {
  const est = ctx.estados[i];
  const inicioAbs = dia * 1440 + turno.inicio;
  const { dias, validas } = validasDoIntervalo(est, dia, inicioAbs, ctx.config);
  const { recebidas, conta } = distribuir(est.recebidas, dias, validas, ctx.config.limites.folgasNaSemana);
  est.recebidas = recebidas;
  // Domingo sem folga: com turno, ou sem turno e fora das folgas que a distribuição dá.
  est.semFolga = [...est.semFolga, ...dias.filter((d) => d % 7 === 6 && !conta.has(d)), ...(dia % 7 === 6 ? [dia] : [])];
  est.seq = est.ultimoDia === dia - 1 ? est.seq + 1 : 1;
  est.ultimoDia = dia;
  est.ultimoFim = Math.max(est.ultimoFim ?? -Infinity, dia * 1440 + turno.fim);
  est.semana7 = est.semana7.slice();
  est.semana7[Math.floor(dia / 7)] += setimos;
  est.turnos = [...est.turnos, { dia, ...turno }];
}
