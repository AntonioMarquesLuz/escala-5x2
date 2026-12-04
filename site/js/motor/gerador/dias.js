// Quem trabalha em cada dia da semana. Cada pessoa, uma depois da outra, fica com o conjunto de dias
// que mais cobre o que ainda falta (estimativa em minutos de pessoa); o domingo é decidido antes,
// pela regra do comércio e pela justiça entre as pessoas.
import { cargaEfetivaMin, tetoDiarioMin } from '../limites.js';

const DOMINGO = 1 << 6;
const temDia = (mask, wd) => (mask >> wd) & 1;
const contar = (mask) => { let c = 0; for (let b = mask; b; b &= b - 1) c++; return c; };

function perfil(ctx, i, semana) {
  const { config, opcoes } = ctx;
  const pessoa = ctx.pessoas[i], est = ctx.estados[i], d0 = semana * 7;
  const carga = cargaEfetivaMin(pessoa, opcoes, semana, config);
  const teto = tetoDiarioMin(pessoa, opcoes, semana, config);
  const cap = [];
  let permitidos = 0;
  for (let wd = 0; wd < 7; wd++) {
    const dd = ctx.dias[d0 + wd];
    cap[wd] = dd.aberto && !pessoa.naoPode.includes(wd) ? Math.min(teto, dd.trabalhavelMax, carga) : 0;
    if (cap[wd] > 0) permitidos |= 1 << wd;
  }
  // Número de dias: o menor que encaixa a carga efetiva, sem tirar as folgas da semana.
  const maiores = cap.filter((c) => c > 0).sort((a, b) => b - a);
  let k = 0;
  for (let soma = 0; k < maiores.length && k < 7 - config.limites.folgasNaSemana && soma < carga; k++) soma += maiores[k];
  const trabalhou = (d) => est.turnos.some((t) => t.dia === d);
  let anterior = 0;
  for (let d = d0 - 1; d >= 0 && trabalhou(d); d--) anterior++;
  let domingosSeguidos = 0;
  for (let d = d0 - 1; d >= 0 && trabalhou(d); d -= 7) domingosSeguidos++;
  let domingosDeFolga = 0;
  for (let d = 6; d < d0; d += 7) if (!trabalhou(d)) domingosDeFolga++;
  const capacidade = maiores.slice(0, k).reduce((x, c) => x + c, 0);
  return { i, cap, permitidos, k, capacidade, anterior, domingosSeguidos, domingosDeFolga, preferida: pessoa.folgaPreferida };
}

function seguidosOk(mask, anterior, max) {
  if (max <= 0) return true;
  for (let wd = 0, seq = anterior; wd < 7; wd++) {
    seq = temDia(mask, wd) ? seq + 1 : 0;
    if (seq > max) return false;
  }
  return true;
}

// Folga preferida atendida (2) e duas folgas juntas (1).
function qualidade(mask, pf) {
  const preferida = pf.preferida === null || !temDia(mask, pf.preferida) ? 2 : 0;
  let juntas = 0;
  for (let wd = 0; wd < 6; wd++) if (!temDia(mask, wd) && !temDia(mask, wd + 1)) juntas = 1;
  return preferida + juntas;
}
// "Primeiro conjunto em ordem": com os bits invertidos, o maior número tem os dias mais cedo.
const ordemDosDias = (mask) => { let r = 0; for (let wd = 0; wd < 7; wd++) r = (r << 1) | temDia(mask, wd); return r; };
const maior = (a, b) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] > b[k]; return false; };

// `sobra[wd]`: pedido do dia menos a capacidade de quem já foi posto nele (pode ser negativa).
function escolher(pf, sobra, pedido, domingo, maxSeq) {
  for (let k = pf.k; k >= 0; k--) {
    let melhor = null;
    for (let mask = 0; mask < 128; mask++) {
      if ((mask & ~pf.permitidos) || contar(mask) !== k || !seguidosOk(mask, pf.anterior, maxSeq)) continue;
      if ((domingo === 'proibido' && mask & DOMINGO) || (domingo === 'obrigatorio' && !(mask & DOMINGO))) continue;
      let valor = 0, equilibrio = 0;
      for (let wd = 0; wd < 7; wd++) if (temDia(mask, wd)) {
        valor += Math.min(pf.cap[wd], Math.max(0, sobra[wd]));
        // Prioridade 3: o que passa do pedido vai para os dias proporcionalmente menos supridos.
        equilibrio += Math.floor((sobra[wd] * 1000) / Math.max(1, pedido[wd]));
      }
      const c = { mask, chave: [valor, equilibrio, qualidade(mask, pf), ordemDosDias(mask)] };
      if (!melhor || maior(c.chave, melhor.chave)) melhor = c;
    }
    if (melhor) return melhor.mask;
  }
  return domingo === 'obrigatorio' ? escolher(pf, sobra, pedido, 'livre', maxSeq) : 0;
}

function guloso(perfis, pedido, regras, maxSeq) {
  const sobra = pedido.slice(), masks = new Map();
  for (const pf of perfis) {
    const mask = escolher(pf, sobra, pedido, regras.get(pf.i) ?? 'livre', maxSeq);
    masks.set(pf.i, mask);
    for (let wd = 0; wd < 7; wd++) if (temDia(mask, wd)) sobra[wd] -= pf.cap[wd];
  }
  return masks;
}

function faltaEstimada(perfis, pedido, masks) {
  let total = 0;
  for (let wd = 0; wd < 7; wd++) {
    let coberto = 0;
    for (const pf of perfis) if (temDia(masks.get(pf.i), wd)) coberto += pf.cap[wd];
    total += Math.max(0, pedido[wd] - coberto);
  }
  return total;
}

// Devolve, para cada índice de pessoa da `ordem`, o conjunto dos dias (0 a 27) em que ela trabalha.
export function planejarSemana(ctx, semana, ordem) {
  const { config, opcoes } = ctx;
  const { domingosSeguidosMax } = config.limites;
  const maxSeq = config.leituras.maxDiasSeguidos, d0 = semana * 7;
  const pedido = Array.from({ length: 7 }, (_, wd) => (ctx.dias[d0 + wd].aberto ? ctx.dias[d0 + wd].pedidoMin : 0));
  // Quem tem mais capacidade escolhe primeiro, para a estimativa de quem vem depois ser fiel;
  // entre capacidades iguais, vale a ordem girada (prioridade 8).
  const perfis = ordem.map((i) => perfil(ctx, i, semana)).sort((a, b) => b.capacidade - a.capacidade);

  // Domingo: folga quem já trabalhou os domingos seguidos que a regra permite; depois, das que podem,
  // quantas a cobertura dispensa (e o bastante para cada uma folgar um domingo a cada
  // domingosSeguidosMax + 1), começando por quem teve menos domingos de folga.
  const regras = new Map();
  if (opcoes.domingoComercio && ctx.dias[d0 + 6].aberto) {
    const podem = perfis.filter((pf) => pf.permitidos & DOMINGO);
    const forcados = podem.filter((pf) => pf.domingosSeguidos >= domingosSeguidosMax);
    const livres = podem.filter((pf) => pf.domingosSeguidos < domingosSeguidosMax);
    for (const pf of forcados) regras.set(pf.i, 'proibido');
    const primeira = guloso(perfis, pedido, regras, maxSeq);
    const querem = livres.filter((pf) => primeira.get(pf.i) & DOMINGO).length;
    const minimo = Math.ceil(podem.length / (domingosSeguidosMax + 1));
    const folgam = Math.max(livres.length - querem, minimo - forcados.length, 0);
    [...livres].sort((a, b) => a.domingosDeFolga - b.domingosDeFolga || b.domingosSeguidos - a.domingosSeguidos)
      .forEach((pf, k) => regras.set(pf.i, k < folgam ? 'proibido' : 'obrigatorio'));
  }
  const masks = guloso(perfis, pedido, regras, maxSeq);

  // Folga preferida: troca o dia preferido por outro quando a falta estimada não aumenta.
  for (const pf of perfis) {
    const atual = masks.get(pf.i);
    const domingoFixo = regras.has(pf.i);
    if (pf.preferida === null || !temDia(atual, pf.preferida) || (pf.preferida === 6 && domingoFixo)) continue;
    const base = faltaEstimada(perfis, pedido, masks);
    let melhor = null;
    for (let b = 0; b < 7; b++) {
      if (temDia(atual, b) || !temDia(pf.permitidos, b) || (b === 6 && domingoFixo)) continue;
      const mask = atual ^ (1 << pf.preferida) ^ (1 << b);
      if (!seguidosOk(mask, pf.anterior, maxSeq)) continue;
      masks.set(pf.i, mask);
      const falta = faltaEstimada(perfis, pedido, masks);
      masks.set(pf.i, atual);
      const c = { mask, chave: [-falta, qualidade(mask, pf), ordemDosDias(mask)] };
      if (falta <= base && (!melhor || maior(c.chave, melhor.chave))) melhor = c;
    }
    if (melhor) masks.set(pf.i, melhor.mask);
  }

  const plano = [];
  for (const pf of perfis) {
    plano[pf.i] = new Set();
    for (let wd = 0; wd < 7; wd++) if (temDia(masks.get(pf.i), wd)) plano[pf.i].add(d0 + wd);
  }
  return plano;
}
