import { pessoa, entradas } from './fixtures.js';
import { almocosIguais } from '../../site/js/dados/formato.js';

// Entradas válidas sorteadas com semente fixa: a mesma semente dá sempre as mesmas entradas.

function mulberry32(semente) {
  let a = semente | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRADE = 30, DIA = 1440;
const DURACOES = [60, 90, 120];

// Situações forçadas a cada 25 sementes, em rodízio.
export const FORCADAS = ['mesmo-nao-pode', 'dia-de-2h', 'carga-4', 'pico-maior-que-a-equipe', 'equipe-de-1'];

export function entradasSorteadas(semente, { noturno = false } = {}) {
  const r = mulberry32(semente);
  const inteiro = (a, b) => a + Math.floor(r() * (b - a + 1));
  const naGrade = (a, b) => GRADE * inteiro(Math.ceil(a / GRADE), Math.floor(b / GRADE));
  const chance = (p) => r() < p;
  const forcada = semente % 25 === 0 ? FORCADAS[(semente / 25 - 1) % FORCADAS.length] : null;

  // Horário de um dia. Diurno: entre 05:00 e 22:00, de 2h a 17h.
  // Noturno: qualquer ponto da grade no mesmo dia, fechamento depois da meia-noite, ou 24 horas.
  const tipo = noturno ? ['qualquer', 'madrugada', '24h'][inteiro(0, 2)] : 'diurno';
  const horario = () => {
    if (tipo === '24h') return { abre: 0, fecha: DIA };
    if (tipo === 'madrugada') {
      const abre = naGrade(720, 1320);
      return { abre, fecha: naGrade(DIA + GRADE, Math.min(abre + DIA, DIA + 600)) };
    }
    const [de, ate] = tipo === 'diurno' ? [300, 1320] : [0, DIA];
    const duracao = naGrade(120, Math.min(1020, ate - de));
    const abre = naGrade(de, ate - duracao);
    return { abre, fecha: abre + duracao };
  };

  const ordem = [0, 1, 2, 3, 4, 5, 6];
  for (let i = 6; i > 0; i--) { const j = inteiro(0, i); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
  const abertos = ordem.slice(0, inteiro(1, 7));
  const horarioPorDia = chance(0.5);
  const geral = horario(), pessoasGeral = inteiro(1, 4);
  const dias = Array.from({ length: 7 }, (_, w) => ({
    aberto: abertos.includes(w), ...(horarioPorDia ? horario() : geral),
    pessoas: horarioPorDia ? inteiro(1, 4) : pessoasGeral, picos: [],
  }));

  if (forcada === 'dia-de-2h') {
    for (const d of horarioPorDia ? [dias[abertos[0]]] : dias) {
      d.abre = Math.min(d.abre, DIA - 120);
      d.fecha = d.abre + 120;
    }
  }
  // O fechamento depois da meia-noite acontece até a abertura do dia seguinte, quando ele abre.
  dias.forEach((d, w) => {
    const seguinte = dias[(w + 1) % 7];
    if (d.aberto && seguinte.aberto && d.fecha - DIA > seguinte.abre) d.fecha = DIA + seguinte.abre;
  });

  if (chance(0.2) || forcada === 'pico-maior-que-a-equipe') {
    for (const w of abertos) {
      const d = dias[w], inicio = naGrade(d.abre, d.fecha - GRADE);
      d.picos.push({ inicio, fim: naGrade(inicio + GRADE, d.fecha), pessoas: d.pessoas + inteiro(1, 2) });
    }
  }
  let fechaAlmoco = null;
  if (chance(0.2)) {
    const inicio = naGrade(660, 780);
    fechaAlmoco = { inicio, fim: inicio + DURACOES[inteiro(0, 2)] };
  }
  const loja = { nome: 'Loja sorteada', dias, horarioPorDia, almocoPorDia: false, almocos: almocosIguais(fechaAlmoco, DURACOES[inteiro(0, 2)]), inicioDoCiclo: null };

  // Com o pico maior que a equipe, a equipe fica em 29 no máximo: o pico (equipe + 1) não passa de 30 pessoas.
  const tamanho = forcada === 'equipe-de-1' ? 1 : Math.min(1 + Math.floor(30 * r() ** 2), forcada === 'pico-maior-que-a-equipe' ? 29 : 30);
  const equipe = Array.from({ length: tamanho }, (_, i) => {
    const naoPode = [];
    if (chance(0.3)) for (let k = inteiro(1, 2); k > 0; k--) { const w = inteiro(0, 6); if (!naoPode.includes(w)) naoPode.push(w); }
    return pessoa('p' + (i + 1), {
      carga: forcada === 'carga-4' ? 4 : chance(0.5) ? 40 : inteiro(4, 39),
      naoPode: naoPode.sort((a, b) => a - b),
      folgaPreferida: chance(0.3) ? inteiro(0, 6) : null,
      naoTrabalhaNoite: chance(0.3),
      foraDaEscala: chance(0.05),
    });
  });
  if (equipe.every((p) => p.foraDaEscala)) equipe[0].foraDaEscala = false;
  if (forcada === 'mesmo-nao-pode') for (const p of equipe) p.naoPode = [abertos[0]];
  if (forcada === 'pico-maior-que-a-equipe') {
    const pico = dias[abertos[0]].picos[0];
    pico.pessoas = Math.max(pico.pessoas, tamanho + 1);
  }

  const domingoComercio = chance(0.8), convencao = chance(0.3), data = r();
  // 29/11/2027: o período atravessa a virada do limite (duas semanas de 42h, duas do limite menor).
  return entradas(loja, equipe, {
    domingoComercio, convencao,
    primeiraSemana: data < 0.1 ? '2027-12-13' : data < 0.2 ? '2027-11-29' : '2026-12-14',
  });
}
