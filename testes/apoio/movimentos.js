import { CONFIG } from '../../site/js/config.js';
import { conferir } from '../../site/js/motor/conferencia.js';
import { calcularCobertura } from '../../site/js/motor/cobertura.js';
import { medirTurno, tocaNoite } from '../../site/js/motor/tempo.js';
import { cargaEfetivaMin } from '../../site/js/motor/limites.js';

// "Cobertura fácil" (§8.3), escrita sem olhar o gerador: um turno novo ou meia hora a mais numa ponta
// (ou 15 minutos, com o noturno ligado, quando o turno que resulta cabe na garantia 8).

const DIA = 1440;

// O fechamento de almoço vale no dia em que cabe inteiro no horário (a regra de calcularCobertura).
export function fechamentoDoDia(loja, diaSemana) {
  const d = loja.dias[diaSemana], f = loja.almocos[diaSemana].fechaAlmoco;
  return f && d.abre <= f.inicio && f.fim <= d.fecha ? f : null;
}

// Tempo de trabalho do dia de funcionamento: o horário menos o fechamento, quando ele vale.
export function jornadaDoDia(loja, diaSemana) {
  const d = loja.dias[diaSemana], f = fechamentoDoDia(loja, diaSemana);
  return d.fecha - d.abre - (f ? f.fim - f.inicio : 0);
}

// Turno mínimo; a exceção é o turno que pega todo o tempo de trabalho de um dia menor que ele
// (dentro do horário e fora do fechamento, trabalhar a jornada inteira é pegar o dia inteiro).
export const trabalhoMinimo = (trabalho, jornada, turnoMinimoMin) =>
  trabalho >= turnoMinimoMin || (jornada < turnoMinimoMin && trabalho === jornada);

const trechosDe = (t) => (t.intervalo ? [[t.inicio, t.intervalo.inicio], [t.intervalo.fim, t.fim]] : [[t.inicio, t.fim]]);

// Dentro do horário do dia de funcionamento e sem minuto de trabalho dentro do fechamento.
export function dentroDoHorario(t, loja) {
  const d = loja.dias[t.dia % 7], f = fechamentoDoDia(loja, t.dia % 7);
  if (!d.aberto || t.inicio < d.abre || t.fim > d.fecha) return false;
  return !f || trechosDe(t).every(([a, b]) => b <= f.inicio || a >= f.fim);
}

// Algum minuto de inicio a fim num dia do calendário em que a pessoa não pode; o dia 28 é uma segunda.
function tocaNaoPode(p, t) {
  const de = Math.floor((t.dia * DIA + t.inicio) / DIA), ate = Math.floor((t.dia * DIA + t.fim - 1) / DIA);
  for (let d = de; d <= ate; d++) if (p.naoPode.includes(d % 7)) return true;
  return false;
}

export function movimentoFacil(entradas, turnos, config = CONFIG) {
  const { loja, equipe, opcoes } = entradas;
  const { gradeMin, gradeNoiteMin, descansoMin, turnoMinimoMin, seguidasMaxMin, semanas } = config.limites;
  const nDias = semanas * 7;
  const medida = (t) => { const m = medirTurno(t, config); return config.leituras.intervaloPelaHoraConvertida ? m.setimos : m.relogioMin * 7; };
  // A exceção do noturno na garantia 8: turno com hora noturna, as duas pontas no quarto de hora e no máximo uma fora da meia hora.
  const cabeNoQuarto = (t) => medirTurno(t, config).reduzidosMin > 0
    && [t.inicio, t.fim].every((x) => x % gradeNoiteMin === 0) && [t.inicio, t.fim].filter((x) => x % gradeMin !== 0).length <= 1;
  const ehErro = (a) => a.nivel === 'erro';
  const antes = calcularCobertura(loja, turnos);

  // faltando[i]: minutos absolutos com gente faltando antes de i. Pôr alguém a trabalhar em [a, b) diminui a falta
  // se e só se faltando[b] > faltando[a] (cada minuto coberto a mais tira 1 da falta onde há falta).
  const faltando = new Int32Array((nDias + 3) * DIA + 1);
  for (const { dia, faltas } of antes.dias) for (const f of faltas) for (let m = f.inicio; m < f.fim; m++) faltando[dia * DIA + m + 1] = 1;
  for (let i = 1; i < faltando.length; i++) faltando[i] += faltando[i - 1];
  const cobreFalta = (dia, a, b) => faltando[dia * DIA + b] > faltando[dia * DIA + a];

  // Toda regra de erro é de uma pessoa só e sai só dos turnos dela: com erro em outra pessoa, nenhum
  // movimento desta conta; para esta, basta conferir a pessoa sozinha. A loja ali só daria falta de
  // cobertura (aviso), então vai fechada, o que poupa tempo.
  const comErro = new Set(conferir(entradas, turnos, config).filter(ehErro).map((a) => a.pessoaId));
  const lojaFechada = { ...loja, dias: loja.dias.map((d) => ({ ...d, aberto: false })) };

  // Devolve { novos } com a escala nova, ou a lista de erros da conferência, ou null por outro motivo.
  const conta = (p, velho, novo) => {
    if (!dentroDoHorario(novo, loja) || tocaNaoPode(p, novo)) return null;
    const semana = Math.floor(novo.dia / 7);
    const meus = turnos.filter((t) => t.pessoaId === p.id && t !== velho);
    const feito = meus.filter((t) => Math.floor(t.dia / 7) === semana).reduce((s, t) => s + medirTurno(t, config).setimos, 0);
    if (feito + medirTurno(novo, config).setimos > cargaEfetivaMin(p, entradas, semana, config) * 7) return null;
    const erros = conferir({ loja: lojaFechada, equipe: [p], opcoes, jornadas: entradas.jornadas }, [...meus, novo], config).filter(ehErro);
    if (erros.length > 0) return erros;
    const novos = velho ? turnos.map((t) => (t === velho ? novo : t)) : [...turnos, novo];
    return calcularCobertura(loja, novos).faltaTotalMin < antes.faltaTotalMin ? { novos } : null;
  };
  const escala = (r) => (r && !Array.isArray(r) ? r.novos : null);

  for (const p of equipe) {
    if (p.foraDaEscala || [...comErro].some((id) => id !== p.id)) continue;
    const meus = turnos.filter((t) => t.pessoaId === p.id);

    // Ponta: meia hora antes ou depois e, com o noturno ligado, 15 minutos, quando o turno que resulta
    // cabe na garantia 8; o trecho acrescentado é trabalho e precisa cair em falta.
    for (const t of meus) for (const x of config.noturno ? [gradeMin, gradeNoiteMin] : [gradeMin]) {
      for (const [novo, a, b] of [[{ ...t, inicio: t.inicio - x }, t.inicio - x, t.inicio], [{ ...t, fim: t.fim + x }, t.fim, t.fim + x]]) {
        if (!cobreFalta(t.dia, a, b) || (x !== gradeMin && !cabeNoQuarto(novo))) continue;
        const r = escala(conta(p, t, novo)); if (r) return r;
      }
    }

    // Turno novo num dia de funcionamento em que não começa turno dela.
    const dias = new Set(meus.map((t) => t.dia));
    const ocupados = meus.map((t) => [t.dia * DIA + t.inicio, t.dia * DIA + t.fim]);
    for (let dia = 0; dia < nDias; dia++) {
      const w = dia % 7, d = loja.dias[w];
      // O turno começa no próprio dia, então um dia de "não pode" o recusa inteiro.
      if (!d.aberto || dias.has(dia) || p.naoPode.includes(w)) continue;
      const jornada = jornadaDoDia(loja, w), f = fechamentoDoDia(loja, w);
      // Cada minuto de trabalho vale ao menos 7 sétimos: sem carga livre para o menor turno, nenhum cabe.
      const semana = Math.floor(dia / 7);
      const livre = cargaEfetivaMin(p, entradas, semana, config) * 7
        - meus.filter((t) => Math.floor(t.dia / 7) === semana).reduce((s, t) => s + medirTurno(t, config).setimos, 0);
      if (livre < Math.min(turnoMinimoMin, jornada) * 7) continue;

      // Atalhos, só para quem está sem erro (então todo erro que aparece vem do turno novo):
      // dias-seguidos depende só do conjunto de dias, e recusa o dia inteiro; num turno sem minuto noturno,
      // todo erro salvo seis-horas-seguidas depende só de dia, começo, fim, trabalho e duração do intervalo,
      // iguais em todas as posições do intervalo, e recusa as outras posições.
      const atalho = !comErro.has(p.id);
      // O turno começa antes das 24h do seu dia (§7.4; formato.js recusa o resto).
      comecos: for (let a = d.abre; a < Math.min(d.fecha, DIA); a += gradeMin) {
        for (let b = a + gradeMin; b <= d.fecha; b += gradeMin) {
          // Nenhum minuto faltando entre a e b: nenhum turno dentro de [a, b) diminui a falta.
          if (!cobreFalta(dia, a, b)) continue;
          // Descanso de 11h: um turno começado antes que termine a menos de 11h de a, ou um começado em a ou depois
          // que comece a menos de 11h de b, dá descanso-11h na conferência para qualquer turno [a, b).
          const ia = dia * DIA + a, ib = dia * DIA + b;
          if (ocupados.some(([x, y]) => (x < ia ? ia - y : x - ib) < descansoMin)) continue;

          const base = { pessoaId: p.id, dia, inicio: a, fim: b, intervalo: null, manual: false };
          const candidatos = [];
          if (f && a < f.fim && b > f.inicio) {
            // Toca o fechamento: só vale atravessando-o, com ele como único intervalo.
            if (a < f.inicio && b > f.fim) candidatos.push({ ...base, intervalo: { inicio: f.inicio, fim: f.fim } });
          } else if (medida(base) <= seguidasMaxMin * 7) {
            candidatos.push(base);
          } else {
            const rev = loja.almocos[w].almocoRevezamento;
            for (let i = a + gradeMin; i + rev < b; i += gradeMin) candidatos.push({ ...base, intervalo: { inicio: i, fim: i + rev } });
          }
          const diurno = !tocaNoite(base, config);
          for (const t of candidatos) {
            const trabalho = t.fim - t.inicio - (t.intervalo ? t.intervalo.fim - t.intervalo.inicio : 0);
            if (!trabalhoMinimo(trabalho, jornada, turnoMinimoMin)) continue;
            if (!trechosDe(t).some(([x, y]) => cobreFalta(dia, x, y))) continue;
            const r = conta(p, null, t);
            if (!Array.isArray(r)) { if (r) return r.novos; continue; }
            if (atalho && r.some((e) => e.regra === 'dias-seguidos')) break comecos;
            if (atalho && diurno && r.some((e) => e.regra !== 'seis-horas-seguidas')) break;
          }
        }
      }
    }
  }
  return null;
}
