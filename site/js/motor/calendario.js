import { CONFIG } from '../config.js';

// Índice 0 = segunda. Datas sempre locais (nunca toISOString).
export const CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const LONGOS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

const doisDigitos = (n) => String(n).padStart(2, '0');
const deIso = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const ddmmaaaa = (iso) => `${ddmm(iso)}/${iso.slice(0, 4)}`;

export function isoDe(data) {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

export function somarDias(iso, n) {
  const d = deIso(iso);
  d.setDate(d.getDate() + n);
  return isoDe(d);
}

const diasDesdeSegunda = (data) => (data.getDay() + 6) % 7;

export function segundaEmCurso(hoje) {
  return somarDias(isoDe(hoje), -diasDesdeSegunda(hoje));
}

export function segundaPadrao(hoje) {
  const atras = diasDesdeSegunda(hoje);
  return somarDias(isoDe(hoje), atras === 0 ? 0 : 7 - atras);
}

export function dataDoDia(primeiraSemana, dia) {
  return somarDias(primeiraSemana, dia);
}

export function feriadosDoPeriodo(primeiraSemana, config = CONFIG) {
  const total = config.limites.semanas * 7, achados = [];
  for (let dia = 0; dia < total; dia++) {
    if (config.feriados.includes(dataDoDia(primeiraSemana, dia).slice(5))) achados.push(dia);
  }
  return achados;
}

export function rotuloDoDia(primeiraSemana, dia) {
  return { curto: CURTOS[dia % 7], longo: LONGOS[dia % 7], data: ddmm(dataDoDia(primeiraSemana, dia)) };
}

export function periodoDaSemana(primeiraSemana, semana) {
  const ini = dataDoDia(primeiraSemana, semana * 7), fim = dataDoDia(primeiraSemana, semana * 7 + 6);
  return { inicio: ddmm(ini), fim: ddmm(fim), inicioCompleto: ddmmaaaa(ini), fimCompleto: ddmmaaaa(fim) };
}

export function diasEntre(de, ate) {
  return Math.round((deIso(ate) - deIso(de)) / 86400000);
}

export function ehSegunda(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = deIso(iso);
  return isoDe(d) === iso && d.getDay() === 1;
}
