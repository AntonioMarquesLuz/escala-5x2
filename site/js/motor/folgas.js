import { CONFIG } from '../config.js';

const inicioAbs = (t) => t.dia * 1440 + t.inicio;

// Folgas da pessoa no período (§7.2, descanso em volta da folga, e §7.5).
export function folgasDaPessoa(turnosDaPessoa, pessoa, config = CONFIG) {
  const { semanas, folgasNaSemana, descansoMin } = config.limites;
  const nDias = semanas * 7, porFolgaMin = config.leituras.descansoFolgaHoras * 60;
  const turnos = [...turnosDaPessoa].sort((a, b) => inicioAbs(a) - inicioAbs(b));
  const trabalho = new Array(nDias).fill(false);
  for (const t of turnos) trabalho[t.dia] = true;
  const diasSemTurno = (depoisDe, antesDe) =>
    Array.from({ length: Math.max(0, Math.min(antesDe, nDias) - depoisDe - 1) }, (_, i) => depoisDe + 1 + i);

  // Intervalos entre inícios de turno; antes do primeiro e depois do último, o tempo livre é sem limite (Infinity).
  // O livre conta do fim mais tardio entre todos os turnos anteriores: turno sobreposto nunca dá livre positivo.
  const intervalos = [];
  let fimMax = -Infinity, diaAnterior = -1;
  for (const t of turnos) {
    intervalos.push({ dias: diasSemTurno(diaAnterior, t.dia), livreMin: inicioAbs(t) - fimMax });
    fimMax = Math.max(fimMax, t.dia * 1440 + t.fim);
    diaAnterior = t.dia;
  }
  intervalos.push({ dias: diasSemTurno(diaAnterior, nDias), livreMin: Infinity });

  const conta = new Array(nDias).fill(false), folgasPorSemana = new Array(semanas).fill(0), semDescanso = [];
  const marcar = (d) => { conta[d] = true; folgasPorSemana[Math.floor(d / 7)]++; };
  for (const { dias, livreMin } of intervalos) {
    const validas = porFolgaMin === 0 ? dias.length
      : Math.min(dias.length, Math.max(0, Math.floor((livreMin - descansoMin) / porFolgaMin)));
    let resta = validas;
    // Cada semana recebe, dos primeiros dias dela, o que lhe falta; a sobra vai para os primeiros dias ainda sem folga.
    // A mesma distribuição está em gerador/valida.js (distribuir), escrita à parte de propósito: mudou uma, muda a outra.
    for (const d of dias) if (resta > 0 && folgasPorSemana[Math.floor(d / 7)] < folgasNaSemana) { marcar(d); resta--; }
    for (const d of dias) if (resta > 0 && !conta[d]) { marcar(d); resta--; }
    for (const d of dias) {
      if (!conta[d]) semDescanso.push({ dia: d, horasLivresMin: livreMin, faltouMin: descansoMin + (validas + 1) * porFolgaMin - livreMin });
    }
  }

  const rotulos = conta.map((vale, d) => {
    if (trabalho[d]) return 'trabalho';
    if (pessoa.naoPode.includes(d % 7)) return 'nao-pode';
    return vale ? 'folga' : 'sem-turno';
  });
  return { rotulos, conta, folgasPorSemana, semDescanso };
}
