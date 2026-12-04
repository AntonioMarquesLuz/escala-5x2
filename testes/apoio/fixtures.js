import { CONFIG } from '../../site/js/config.js';

// Configuração de referência: primeira coisa ao importar.
CONFIG.noturno = false;
Object.assign(CONFIG.leituras, { prorrogacao: true, descansoFolgaHoras: 24, maxDiasSeguidos: 6, intervaloPelaHoraConvertida: true });

export const COM_NOTURNO = { ...CONFIG, noturno: true, leituras: { ...CONFIG.leituras } };

export function comLeitura(chave, valor) {
  return { ...COM_NOTURNO, leituras: { ...COM_NOTURNO.leituras, [chave]: valor } };
}

const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

const dia = (aberto, abre, fecha, pessoas) => ({ aberto, abre, fecha, pessoas, picos: [] });
const loja = (dias, horarioPorDia) => ({ nome: 'Loja de teste', dias, horarioPorDia, fechaAlmoco: null, almocoRevezamento: 60 });

export function lojaTodosOsDias(abre, fecha, pessoas = 1) {
  const a = minutos(abre), f = minutos(fecha);
  return loja(Array.from({ length: 7 }, () => dia(true, a, f <= a ? f + 1440 : f, pessoas)), false);
}

export function lojaDoAtalho(id, pessoas = 1) {
  const { dias } = CONFIG.atalhos.find((a) => a.id === id);
  return loja(dias.map((d) => (d ? dia(true, d[0], d[1], pessoas) : dia(false, 480, 1080, pessoas))), true);
}

export function pessoa(id, extras = {}) {
  return { id, nome: id, funcao: '', carga: 40, folgaPreferida: null, naoPode: [],
           naoTrabalhaNoite: false, foraDaEscala: false, ...extras };
}

export function entradas(loja, equipe, opcoes = {}) {
  return { loja, equipe, opcoes: { primeiraSemana: '2026-12-14', domingoComercio: true, convencao: false, ...opcoes } };
}

export function turno(pessoaId, dia, inicio, fim, almoco = null) {
  const i = minutos(inicio);
  let f = minutos(fim);
  if (f <= i) f += 1440;
  let intervalo = null;
  if (almoco) {
    let a = minutos(almoco[0]);
    if (a < i) a += 1440;
    let b = minutos(almoco[1]);
    if (b <= a) b += 1440;
    intervalo = { inicio: a, fim: b };
  }
  return { pessoaId, dia, inicio: i, fim: f, intervalo, manual: false };
}
