// Cópia em arquivo: monta o texto, dá nome, abre (fronteira de confiança: o arquivo vem de fora) e importa.
// Só decisões: escolher o arquivo, medir, confirmar e baixar ficam com as telas.
import { CONFIG } from '../config.js';
import { isoDe } from '../motor/calendario.js';
import { FORMATO, converter, validarDados } from './formato.js';

const APP = 'escala-5x2';
const INVALIDO = Object.freeze({ ok: false, erro: 'invalido' });

export function montarCopia(dados, agora) {
  const v = validarDados(dados);
  if (!v.ok) throw new TypeError('dados inválidos: a cópia não seria aberta depois');
  return JSON.stringify({ app: APP, formato: FORMATO, salvoEm: agora.toISOString(), dados: v.dados });
}

export function nomeDoArquivo(nomeDaLoja, agora) {
  const peca = String(nomeDaLoja).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
  return `escala-5x2-${peca ? peca + '-' : ''}${isoDe(agora)}.json`;
}

export function abrirCopia(texto, tamanhoBytes, config = CONFIG) {
  try {
    const max = config.limites.copiaMaxBytes;
    if (tamanhoBytes > max || (typeof texto === 'string' && texto.length > max)) return { ok: false, erro: 'grande-demais' };
    if (typeof texto !== 'string') return INVALIDO;
    const env = JSON.parse(texto);
    if (env === null || typeof env !== 'object' || Array.isArray(env) || env.app !== APP) return INVALIDO;
    if (!Number.isInteger(env.formato) || env.formato < 1) return INVALIDO;
    if (env.formato > FORMATO) return { ok: false, erro: 'formato-novo' };
    const c = converter(env.dados);
    if (!c.ok) return c;
    const v = validarDados(c.dados, config);
    return v.ok ? v : INVALIDO;
  } catch { return INVALIDO; }
}

export function importarCopia(armazenamento, texto, tamanhoBytes, config = CONFIG) {
  const r = abrirCopia(texto, tamanhoBytes, config);
  if (!r.ok) return r;
  if (!armazenamento.substituir(r.dados).ok) return { ok: false, erro: 'sem-espaco' };
  armazenamento.liberar();
  return r;
}
