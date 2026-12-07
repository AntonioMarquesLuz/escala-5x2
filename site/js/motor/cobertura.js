import { CONFIG } from '../config.js';
import { medirTurno } from './tempo.js';

// Pessoas pedidas minuto a minuto, de abre a fecha (minutos da 0h do dia de abertura).
function pedidoPorMinuto(loja, diaSemana) {
  const d = loja.dias[diaSemana];
  const pedido = new Array(d.fecha - d.abre).fill(d.pessoas);
  const preencher = (inicio, fim, pessoas) => {
    for (let m = Math.max(inicio, d.abre); m < Math.min(fim, d.fecha); m++) pedido[m - d.abre] = pessoas;
  };
  for (const p of d.picos) preencher(p.inicio, p.fim, p.pessoas);
  const a = loja.almocos[diaSemana].fechaAlmoco;
  if (a && d.abre <= a.inicio && a.fim <= d.fecha) preencher(a.inicio, a.fim, 0);
  return pedido;
}

export function demandaDoDia(loja, diaSemana) {
  const d = loja.dias[diaSemana];
  if (!d.aberto || d.fecha <= d.abre) return [];   // loja que fecha antes de abrir: o formato aceita, ninguém é pedido
  const pedido = pedidoPorMinuto(loja, diaSemana);
  const trechos = [];
  pedido.forEach((pessoas, i) => {
    if (pessoas <= 0) return;
    const m = d.abre + i, ultimo = trechos[trechos.length - 1];
    if (ultimo && ultimo.fim === m && ultimo.pessoas === pessoas) ultimo.fim = m + 1;
    else trechos.push({ inicio: m, fim: m + 1, pessoas });
  });
  return trechos;
}

export function calcularCobertura(loja, turnos, config = CONFIG) {
  const nDias = config.limites.semanas * 7;
  // Presença por minuto absoluto: marca início e fim de cada trecho e acumula uma vez (custo: minutos + turnos).
  const marcas = new Int32Array((nDias + 3) * 1440 + 1);
  for (const t of turnos) {
    for (const { inicio, fim } of medirTurno(t, config).trechos) {
      const a = t.dia * 1440 + inicio, b = Math.min(t.dia * 1440 + fim, marcas.length - 1);
      marcas[a]++; marcas[b]--;
    }
  }
  const presentes = new Int32Array(marcas.length);
  for (let i = 0, soma = 0; i < marcas.length; i++) { soma += marcas[i]; presentes[i] = soma; }

  const dias = [];
  for (let dia = 0; dia < nDias; dia++) {
    const resumo = { dia, pedidoMin: 0, cobertoMin: 0, faltaMin: 0, faltas: [] };
    dias.push(resumo);
    for (const { inicio, fim, pessoas } of demandaDoDia(loja, dia % 7)) {
      for (let m = inicio; m < fim; m++) {
        const coberto = Math.min(presentes[dia * 1440 + m], pessoas), faltam = pessoas - coberto;
        resumo.pedidoMin += pessoas; resumo.cobertoMin += coberto; resumo.faltaMin += faltam;
        if (faltam <= 0) continue;
        const ultima = resumo.faltas[resumo.faltas.length - 1];
        if (ultima && ultima.fim === m && ultima.faltam === faltam) ultima.fim = m + 1;
        else resumo.faltas.push({ inicio: m, fim: m + 1, faltam });
      }
    }
  }
  const semanas = Array.from({ length: config.limites.semanas }, (_, s) => {
    const sete = dias.slice(7 * s, 7 * s + 7), soma = (k) => sete.reduce((x, d) => x + d[k], 0);
    return { pedidoMin: soma('pedidoMin'), cobertoMin: soma('cobertoMin'), faltaMin: soma('faltaMin') };
  });
  return { dias, semanas, faltaTotalMin: semanas.reduce((x, s) => x + s.faltaMin, 0) };
}
