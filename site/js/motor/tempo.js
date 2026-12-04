import { CONFIG } from '../config.js';

export function paraMinutos(texto) {
  const [h, m] = texto.split(':').map(Number);
  return h * 60 + m;
}

const doisDigitos = (n) => String(n).padStart(2, '0');

export function hhmm(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return `${doisDigitos(Math.floor(m / 60))}:${doisDigitos(m % 60)}`;
}

// Noites no eixo do turno (minutos da 0h de turno.dia): [N, N + duracao), com N = noiteInicio + 1440 × k.
function noites(config) {
  const { noiteInicio, noiteFim } = config.limites;
  const duracao = noiteFim + 1440 - noiteInicio;
  return [-1, 0, 1, 2].map((k) => ({ de: noiteInicio + 1440 * k, ate: noiteInicio + 1440 * k + duracao }));
}

const sobreposicao = (a, b, de, ate) => Math.max(0, Math.min(b, ate) - Math.max(a, de));

export function medirTurno(turno, config = CONFIG) {
  const { inicio, fim, intervalo } = turno;
  const faixas = intervalo ? [[inicio, intervalo.inicio], [intervalo.fim, fim]] : [[inicio, fim]];
  const periodos = noites(config).map(({ de, ate }) => ({
    de,
    // Prorrogação: o turno cobre a noite inteira, então o que passa do fim da noite também é reduzido.
    ate: config.leituras.prorrogacao && inicio <= de && fim > ate ? fim : ate,
  }));
  const trechos = faixas.map(([a, b]) => {
    const reduzidos = periodos.reduce((soma, p) => soma + sobreposicao(a, b, p.de, p.ate), 0);
    const relogioMin = b - a;
    return { inicio: a, fim: b, relogioMin, reduzidosMin: reduzidos, setimos: 7 * (relogioMin - reduzidos) + 8 * reduzidos };
  });
  const soma = (chave) => trechos.reduce((s, t) => s + t[chave], 0);
  const relogioMin = soma('relogioMin');
  const reduzidosMin = soma('reduzidosMin');
  return {
    relogioMin, diurnosMin: relogioMin - reduzidosMin, reduzidosMin, setimos: soma('setimos'),
    trechos: trechos.map(({ inicio: i, fim: f, relogioMin: r, setimos }) => ({ inicio: i, fim: f, relogioMin: r, setimos })),
  };
}

export function tocaNoite(turno, config = CONFIG) {
  return noites(config).some(({ de, ate }) => sobreposicao(turno.inicio, turno.fim, de, ate) > 0);
}

export function formatarMinutos(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h${doisDigitos(m)}`;
}

export function formatarSetimos(setimos) {
  const segundos = Math.floor((setimos * 120 + 7) / 14); // setimos × 60 ÷ 7, arredondado, só com inteiros
  return `${Math.floor(segundos / 3600)}h${doisDigitos(Math.floor(segundos / 60) % 60)}min${doisDigitos(segundos % 60)}s`;
}

export function formatarTrabalho(setimos) {
  return setimos % 7 === 0 ? formatarMinutos(setimos / 7) : formatarSetimos(setimos);
}

export function totalDaSemana(turnos, config = CONFIG) {
  let diurnosMin = 0, reduzidosMin = 0, setimos = 0;
  for (const t of turnos) {
    const m = medirTurno(t, config);
    diurnosMin += m.diurnosMin; reduzidosMin += m.reduzidosMin; setimos += m.setimos;
  }
  let texto = formatarMinutos(diurnosMin);
  if (reduzidosMin > 0) {
    const noturnas = `${formatarMinutos(reduzidosMin)} noturnas × 8/7 = ${formatarTrabalho(setimos)}`;
    texto = diurnosMin > 0 ? `${texto} diurnas + ${noturnas}` : noturnas;
  }
  return { diurnosMin, reduzidosMin, setimos, texto };
}
