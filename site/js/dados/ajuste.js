// Ajuste manual de um dia da escala. Puro: sem DOM, sem armazenamento, e nunca muda o que recebe.
import { CONFIG } from '../config.js';
import { tetoDiarioMin } from '../motor/limites.js';
import { medirTurno, tocaNoite } from '../motor/tempo.js';
import { arredondarNaGrade, lojaTemNoturno } from './loja.js';

const doDia = (dados, pessoaId, dia) => dados.escala.turnos.find((t) => t.pessoaId === pessoaId && t.dia === dia);
// a marca não mexe em `entradas`: ajustar não desatualiza a escala
const comTurnos = (dados, turnos) => ({ ...dados, escala: { ...dados.escala, turnos, ajustada: true } });

/** Quem passa por cima do fechamento para o almoço almoça no fechamento; senão null. */
function fechamentoDeQuem(loja, dia, inicio, fim) {
  const f = loja.almocos[dia % 7].fechaAlmoco;
  return f !== null && f.inicio < f.fim && inicio < f.inicio && fim > f.fim ? { inicio: f.inicio, fim: f.fim } : null;
}

/** Até 6h de trabalho, sem intervalo (Súmula 118 do TST): turno corrido do mesmo trabalho e, se atravessa o
 *  fechamento ou entra nele, do lado que guarda mais dele (no empate, a manhã). O lado pode ser menor: a conferência avisa. */
function semIntervaloAte6h(loja, dia, inicio, fim, intervalo, config) {
  if (intervalo === null) return { inicio, fim, intervalo };
  // Medido como na conferência (§7.4): pela hora convertida, se a leitura estiver ligada.
  const m = medirTurno({ inicio, fim, intervalo }, config);
  if ((config.leituras.intervaloPelaHoraConvertida ? m.setimos : m.relogioMin * 7) > config.limites.seguidasMaxMin * 7) return { inicio, fim, intervalo };
  const trabalho = fim - inicio - (intervalo.fim - intervalo.inicio);
  const f = loja.almocos[dia % 7].fechaAlmoco;
  if (f === null || f.inicio >= f.fim || inicio >= f.fim || inicio + trabalho <= f.inicio) return { inicio, fim: inicio + trabalho, intervalo: null };
  const manha = f.inicio - inicio, tarde = Math.min(trabalho, loja.dias[dia % 7].fecha - f.fim);
  return manha >= tarde ? { inicio, fim: f.inicio, intervalo: null } : { inicio: f.fim, fim: f.fim + tarde, intervalo: null };
}

/** O almoço no meio do trabalho, na grade. Não confere se cabe. */
export function almocoPadrao(loja, dia, inicio, fim, config = CONFIG) {
  const duracao = loja.almocos[dia % 7].almocoRevezamento, { gradeMin } = config.limites;
  const antes = Math.floor((fim - inicio - duracao) / 2 / gradeMin) * gradeMin;
  return { inicio: inicio + antes, fim: inicio + antes + duracao };
}

export function turnoSugerido(dados, pessoaId, dia, config = CONFIG) {
  const { loja } = dados, { gradeMin, seguidasMaxMin } = config.limites;
  const semana = Math.floor(dia / 7);
  const daSemana = dados.escala.turnos.filter((t) => t.pessoaId === pessoaId && Math.floor(t.dia / 7) === semana).sort((a, b) => a.dia - b.dia);
  let inicio, fim, intervalo;
  if (daSemana.length > 0) {
    const grupos = new Map();
    for (const t of daSemana) {
      const chave = JSON.stringify([t.inicio, t.fim, t.intervalo === null ? null : [t.intervalo.inicio, t.intervalo.fim]]);
      grupos.set(chave, { t, n: (grupos.get(chave)?.n ?? 0) + 1 });
    }
    let melhor = null;
    for (const g of grupos.values()) if (melhor === null || g.n > melhor.n) melhor = g;
    ({ inicio, fim } = melhor.t);
    intervalo = melhor.t.intervalo === null ? null : { ...melhor.t.intervalo };
    intervalo = fechamentoDeQuem(loja, dia, inicio, fim) ?? intervalo;
  } else {
    const { abre, fecha } = loja.dias[dia % 7];
    const pessoa = dados.equipe.find((p) => p.id === pessoaId);
    const teto = tetoDiarioMin(pessoa, dados.opcoes, semana, config);
    const trabalho = Math.floor(teto / gradeMin) * gradeMin;
    inicio = abre;
    fim = inicio + trabalho + loja.almocos[dia % 7].almocoRevezamento;
    if (fecha > inicio && fim > fecha) fim = fecha;
    const almocoDe = (f) => fechamentoDeQuem(loja, dia, inicio, f) ?? (f - inicio > seguidasMaxMin ? almocoPadrao(loja, dia, inicio, f, config) : null);
    intervalo = almocoDe(fim);
    // Com a hora noturna o trabalho passa do relógio: recua a saída, na grade da noite, até caber no teto como a conferência mede.
    if (config.noturno) {
      const passo = (f) => (tocaNoite({ inicio, fim: f }, config) ? config.limites.gradeNoiteMin : gradeMin);
      while (fim - passo(fim) > inicio && medirTurno({ inicio, fim, intervalo }, config).setimos > teto * 7) {
        fim -= passo(fim); intervalo = almocoDe(fim);
      }
    }
  }
  return { pessoaId, dia, ...semIntervaloAte6h(loja, dia, inicio, fim, intervalo, config), manual: true };
}

/** O rascunho que o diálogo edita. Só cópias: mexer nele nunca mexe nos dados. */
export function rascunhoDoDia(dados, pessoaId, dia, config = CONFIG) {
  const atual = doDia(dados, pessoaId, dia);
  const fonte = atual ?? turnoSugerido(dados, pessoaId, dia, config);
  return {
    trabalha: atual !== undefined, inicio: fonte.inicio, fim: fonte.fim, comAlmoco: fonte.intervalo !== null,
    almoco: fonte.intervalo ? { ...fonte.intervalo } : almocoPadrao(dados.loja, dia, fonte.inicio, fonte.fim, config),
  };
}

export function virarFolga(dados, pessoaId, dia) {
  if (!doDia(dados, pessoaId, dia)) return dados;
  return comTurnos(dados, dados.escala.turnos.filter((t) => !(t.pessoaId === pessoaId && t.dia === dia)));
}

export function virarTrabalho(dados, pessoaId, dia, config = CONFIG) {
  if (doDia(dados, pessoaId, dia)) return dados;
  return comTurnos(dados, [...dados.escala.turnos, turnoSugerido(dados, pessoaId, dia, config)]);
}

/** O primeiro momento com a hora de relógio de `v` depois de `de` (ou nele, com `ouIgual`). */
function depoisDe(v, de, ouIgual) {
  let x = v % 1440;
  while (x < de || (x === de && !ouIgual)) x += 1440;
  return x;
}

/** A grade das horas do ajuste: o quarto de hora em loja que entra na noite, com o noturno ligado (§8.2, garantia 8). */
export function gradeDoAjuste(loja, config = CONFIG) {
  const { gradeMin, gradeNoiteMin } = config.limites;
  return config.noturno && lojaTemNoturno(loja, config) ? gradeNoiteMin : gradeMin;
}

export function mudarTurno(dados, pessoaId, dia, novo, config = CONFIG) {
  const { noiteInicio, noiteFim } = config.limites, grade = gradeDoAjuste(dados.loja, config);
  const redondo = (v) => arredondarNaGrade(v, config, grade);
  const e = redondo(novo.inicio), s = redondo(novo.fim);
  const ia = novo.intervalo && redondo(novo.intervalo.inicio), ib = novo.intervalo && redondo(novo.intervalo.fim);
  const arredondado = e.mudou || s.mudou || Boolean(novo.intervalo && (ia.mudou || ib.mudou));
  let { valor: inicio } = e, { valor: fim } = s;
  const fora = (v) => v < noiteFim || v > noiteInicio;
  if (!config.noturno && (fora(inicio) || fora(fim))) return { ok: false, erro: 'noturno-em-breve' };
  if (config.noturno) {
    // horas de relógio: a entrada fica no dia do turno; saída na hora da entrada ou antes é do dia seguinte
    if (inicio === 1440) inicio = 1440 - grade;
    fim = fim % 1440 === inicio ? inicio : depoisDe(fim, inicio, false);
  }
  if (fim <= inicio) return { ok: false, erro: 'fim-antes-do-inicio' };
  let intervalo = fechamentoDeQuem(dados.loja, dia, inicio, fim);
  if (intervalo === null && novo.intervalo !== null) {
    const a = config.noturno ? depoisDe(ia.valor, inicio, true) : ia.valor;
    const b = config.noturno ? depoisDe(ib.valor, a, false) : ib.valor;
    if (!(inicio < a && a < b && b < fim)) return { ok: false, erro: 'intervalo-fora-do-turno' };
    intervalo = { inicio: a, fim: b };
  }
  const turno = { pessoaId, dia, inicio, fim, intervalo, manual: true };
  const turnos = doDia(dados, pessoaId, dia)
    ? dados.escala.turnos.map((t) => (t.pessoaId === pessoaId && t.dia === dia ? turno : t))
    : [...dados.escala.turnos, turno];
  return { ok: true, dados: comTurnos(dados, turnos), arredondado };
}
