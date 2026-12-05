// O horário de cada turno: dia a dia, cada pessoa escalada fica com o turno válido que cobre
// mais minutos ainda descobertos; depois, cada uma refaz a escolha vendo as outras, enquanto melhora.
import { medirTurno, tocaNoite } from '../tempo.js';
import { limitesDoDia, turnoAceito, registrar, copiarEstado, medida } from './valida.js';

// Trabalho e trechos de um candidato. Dia sem hora noturna: conta direta, sem medirTurno.
// Com hora noturna a medida só depende das horas (não do dia): guardada em ctx.medidas.
function estrutura(ctx, dd, s, e, ls, le) {
  if (!dd.temNoite) {
    const trab = (e - s) - (ls === null ? 0 : le - ls);
    const trechos = ls === null ? [e - s] : [ls - s, e - le];
    return { trab7: trab * 7, relogio: trab, trechos7: trechos.map((x) => x * 7), total7: trab * 7 };
  }
  const B = 2882;   // horas de -1 (sem intervalo) a 2880, em base 2882: uma chave numérica única
  const chave = ((s * B + e) * B + (ls ?? -1) + 1) * B + (le ?? -1) + 1;
  let r = ctx.medidas.get(chave);
  if (!r) {
    const m = medirTurno({ inicio: s, fim: e, intervalo: ls === null ? null : { inicio: ls, fim: le } }, ctx.config);
    r = { trab7: m.setimos, relogio: m.relogioMin, trechos7: m.trechos.map((t) => medida(t, ctx.config)), total7: medida(m, ctx.config) };
    ctx.medidas.set(chave, r);
  }
  return r;
}

// Ordem de preferência entre dois candidatos (prioridades da §8.1 e o desempate do turno).
function melhor(a, b) {
  if (!b) return true;
  for (const k of ['ganho', 'trab7', 'faltam', 'peso', 'uso']) if (a[k] !== b[k]) return a[k] > b[k];
  if (a.inicio !== b.inicio) return a.inicio < b.inicio;
  if (a.desvio !== b.desvio) return a.desvio < b.desvio;
  return a.ls < b.ls;
}

// `U`: minutos com falta, acumulados a partir da abertura; `F`: pessoas faltando por minuto, acumuladas igual.
export function melhorTurno(ctx, i, dia, lim, U, F) {
  const { config, loja } = ctx;
  const { gradeMin: g, seguidasMaxMin: seg, almocoMin, almocoMaxMin, noiteInicio, noiteFim } = config.limites;
  const dd = ctx.dias[dia], D = dd.prefD, a0 = dd.abre, L = loja.almocoRevezamento;
  const pessoa = ctx.pessoas[i], est = ctx.estados[i];
  const seis7 = seg * 7, fc = dd.fechamento, meioDoDia = dd.abre + dd.fecha;
  // Com o noturno ligado, num dia com hora noturna, uma ponta pode cair no quarto de hora (§7.4).
  const q = config.noturno && dd.temNoite ? config.limites.gradeNoiteMin : g;
  // "A semana" da prioridade 7: os sete dias anteriores, para a virada da semana não zerar o costume.
  const recentes = est.turnos.filter((t) => t.dia >= dia - 7);
  const soma = (P, x, y) => P[y - a0] - P[x - a0];
  let escolhido = null;

  const comQuarto = (s, e) => q !== g && (s % g !== 0 || e % g !== 0);
  // O candidato com quarto de hora perde para o da meia hora inteira na mesma ponta (cobre o mesmo e mais, e
  // trabalha mais) sempre que este é válido: só vale medi-lo onde a meia hora inteira pode passar de um limite.
  // `trab` e `trecho`: minutos de relógio do candidato e do seu maior trecho. Um minuto vale no máximo 8 sétimos;
  // a conta vale para o maior trecho porque a prorrogação pode mudar o valor do outro.
  const meiaHoraPassa = (s, e, trab, trecho) => 8 * (trab + g - q) > lim.maxTrab7 || 8 * (trecho + g - q) > seis7
    || (s % g !== 0 ? s - (g - q) < lim.inicioMin : e + (g - q) > lim.fimMax);
  // Devolve true se o candidato é válido (para o laço do turno sem intervalo parar no maior).
  // Com intervalo ninguém usa a resposta: quem cobre menos que o escolhido nem é medido.
  const tentar = (s, e, ls, le) => {
    const quarto = comQuarto(s, e);
    if (quarto) {
      const trab = e - s - (ls === null ? 0 : le - ls), trecho = ls === null ? trab : Math.max(ls - s, e - le);
      // s < noiteFim || e > noiteInicio: é o tocaNoite do vão, sem criar objetos, para um turno que começa antes das 24h
      if (pessoa.naoTrabalhaNoite || !meiaHoraPassa(s, e, trab, trecho) || !(s < noiteFim || e > noiteInicio)) return false;
    }
    const ganho = soma(U, s, e) - (ls === null ? 0 : soma(U, ls, le));
    if ((ls !== null || quarto) && escolhido && ganho < escolhido.ganho) return false;
    const m = estrutura(ctx, dd, s, e, ls, le);
    if (quarto && m.trab7 === m.relogio * 7) return false;   // o quarto de hora é só do turno com hora noturna
    if (m.trab7 > lim.maxTrab7 || m.relogio < lim.minTrabMin) return false;
    if (m.trechos7.some((x) => x > seis7)) return false;
    if (ls !== null && (m.total7 <= seis7 || le - ls < almocoMin || le - ls > almocoMaxMin)) return false;   // ver turnoAceito
    if (dd.temNoite && pessoa.naoTrabalhaNoite
      && tocaNoite({ inicio: s, fim: e, intervalo: ls === null ? null : { inicio: ls, fim: le } }, config)) return false;
    const c = {
      inicio: s, fim: e, ls: ls ?? -1, le,
      ganho,
      trab7: m.trab7,
      // Desempate: trabalhar onde falta mais gente (com uma pessoa pedida, igual ao ganho); reveza os almoços.
      faltam: soma(F, s, e) - (ls === null ? 0 : soma(F, ls, le)),
      peso: soma(D, s, e) - (ls === null ? 0 : soma(D, ls, le)),
      uso: recentes.filter((t) => t.inicio === s).length,
      // Almoço perto do meio do dia da loja, onde é mais provável haver outra pessoa (em dobro, sem frações).
      desvio: ls === null ? 0 : Math.abs(ls + le - meioDoDia),
    };
    if (melhor(c, escolhido)) escolhido = c;
    return true;
  };
  const comAlmoco = (s, e, fimLado) => {
    if (e > fimLado) return;
    // Mesma condição de meiaHoraPassa, para o trecho de trabalho depois do almoço.
    // Com quarto de hora, fora dos outros limites só as 6 horas seguidas: o almoço precisa deixar um trecho longo.
    const longo = comQuarto(s, e) && !meiaHoraPassa(s, e, e - s - L, 0) ? seis7 / 8 - (g - q) : -1;
    const de = Math.ceil(Math.max(s + g, e - L - seg) / g) * g;
    for (let ls = de; ls <= Math.min(s + seg, e - L - g); ls += g) {
      if (ls - s > longo || e - L - ls > longo) tentar(s, e, ls, ls + L);
    }
  };

  const quebrada = lim.tetoMin % g !== 0 && !dd.temNoite;   // a saída das 8h24 (convenção)
  // O turno pertence ao dia em que começa (§7.4): a entrada fica antes das 24h do dia.
  for (let s = Math.ceil(lim.inicioMin / q) * q; s < 1440 && s + lim.minTrabMin <= lim.fimMax; s += q) {
    if (fc && s >= fc.inicio && s < fc.fim) continue;
    const p = s % g === 0 ? q : g;   // passo do fim: com a entrada no quarto de hora, a saída fica na grade
    const fimLado = fc && s < fc.inicio ? Math.min(fc.inicio, lim.fimMax) : lim.fimMax;
    for (let e = Math.floor(Math.min(fimLado, s + seg) / p) * p; e >= s + lim.minTrabMin; e -= p) {
      if (tentar(s, e, null, null)) break;
    }
    // Com hora noturna, até 6h de relógio podem passar de 6h de trabalho: só então pedem intervalo.
    const primeiroComAlmoco = dd.temNoite ? s + L + 2 * g : s + seg + g;
    for (let e = Math.ceil(primeiroComAlmoco / p) * p; e <= Math.min(fimLado, s + L + lim.maxTrab7 / 7); e += p) {
      if (comQuarto(s, e) && !meiaHoraPassa(s, e, e - s - L, e - s - L - g)) continue;   // o outro trecho tem ao menos g
      if (e > s + seg || estrutura(ctx, dd, s, e, null, null).trechos7[0] > seis7) comAlmoco(s, e, fimLado);
    }
    if (quebrada) comAlmoco(s, s + L + lim.tetoMin, fimLado);
    if (fc && s < fc.inicio) {   // atravessa o fechamento: o intervalo é o próprio fechamento (decisão 4)
      for (let e = fc.fim + g; e <= lim.fimMax; e += p) tentar(s, e, fc.inicio, fc.fim);
      const e = fc.fim + lim.tetoMin - (fc.inicio - s);
      if (quebrada && e > fc.fim && e <= lim.fimMax) tentar(s, e, fc.inicio, fc.fim);
    }
  }
  return escolhido;
}

// `escalados`: índices das pessoas que o plano põe no dia, na ordem girada da semana.
// `plano`: conjunto de dias de cada pessoa na semana.
export function escalarDia(ctx, dia, escalados, plano) {
  const dd = ctx.dias[dia];
  if (!dd.aberto || escalados.length === 0) return;
  const base = dia * 1440, n = dd.fecha - dd.abre, fimDaSemana = 7 * Math.floor(dia / 7) + 7;
  const U = new Int32Array(n + 1), F = new Int32Array(n + 1);
  const recalcular = () => {
    for (let k = 0; k < n; k++) {
      const m = base + dd.abre + k, faltam = Math.max(0, ctx.demanda[m] - ctx.presenca[m]);
      U[k + 1] = U[k] + (faltam > 0 ? 1 : 0);
      F[k + 1] = F[k] + faltam;
    }
  };
  const marcar = (c, delta) => {
    const trechos = c.ls < 0 ? [[c.inicio, c.fim]] : [[c.inicio, c.ls], [c.le, c.fim]];
    for (const [x, y] of trechos) for (let m = base + x; m < base + y; m++) ctx.presenca[m] += delta;
  };

  const lims = new Map(), antes = new Map(), postos = new Map();
  for (const i of escalados) {
    const depois = [];
    for (let d = dia + 1; d < fimDaSemana; d++) if (plano[i].has(d)) depois.push(d);
    const livresDepois = fimDaSemana - dia - 1 - depois.length;
    const reservaMin = depois.reduce((x, d) => x + (ctx.dias[d].aberto ? ctx.dias[d].minTrabMin : 0), 0);
    const lim = limitesDoDia(ctx, i, dia, livresDepois, reservaMin);
    if (lim) lims.set(i, lim);
  }
  // Quem tem o começo mais tardio (quem fechou ontem) escolhe primeiro; num dia ainda vazio, o empate vai para a
  // entrada mais cedo que ela pode, e não para o fim do dia.
  const ordem = escalados.filter((i) => lims.has(i)).sort((x, y) => lims.get(y).inicioMin - lims.get(x).inicioMin);

  const colocar = (i, c) => {
    const turno = { inicio: c.inicio, fim: c.fim, intervalo: c.ls < 0 ? null : { inicio: c.ls, fim: c.le } };
    if (!turnoAceito(ctx, i, dia, turno, lims.get(i))) return false;
    antes.set(i, copiarEstado(ctx.estados[i]));
    registrar(ctx, i, dia, turno, c.trab7);
    marcar(c, 1);
    postos.set(i, c);
    return true;
  };
  const tirar = (i) => {
    marcar(postos.get(i), -1);
    ctx.estados[i] = antes.get(i);
    postos.delete(i);
  };

  recalcular();
  // Na primeira escolha o desempate por gente faltando fica de fora (F = U): com os outros ainda por pôr,
  // ele empurra gente para o fechamento, e quem fecha não abre o dia seguinte (11h); medido, custa cobertura.
  for (const i of ordem) {
    const c = melhorTurno(ctx, i, dia, lims.get(i), U, U);
    if (c && colocar(i, c)) recalcular();
  }
  // Cada um refaz a escolha vendo os outros; troca só se cobre mais ou, cobrindo igual, onde falta mais gente.
  for (let rodada = 0, mudou = true; mudou && rodada < 4; rodada++) {
    mudou = false;
    for (const i of ordem) {
      if (!postos.has(i)) continue;
      const atual = postos.get(i);
      tirar(i);
      recalcular();
      const somaAtual = (P) => P[atual.fim - dd.abre] - P[atual.inicio - dd.abre]
        - (atual.ls < 0 ? 0 : P[atual.le - dd.abre] - P[atual.ls - dd.abre]);
      const ganhoAtual = somaAtual(U), faltamAtual = somaAtual(F);
      const c = melhorTurno(ctx, i, dia, lims.get(i), U, F);
      if (c && (c.ganho > ganhoAtual || (c.ganho === ganhoAtual && c.faltam > faltamAtual)) && colocar(i, c)) mudou = true;
      else colocar(i, atual);
      recalcular();
    }
  }
  for (const i of escalados) if (postos.has(i)) {
    const c = postos.get(i);
    ctx.turnos.push({ i, dia, inicio: c.inicio, fim: c.fim, intervalo: c.ls < 0 ? null : { inicio: c.ls, fim: c.le } });
  }
}
