// Código do evento: o site guarda só o resumo SHA-256 (CONFIG.codigoEvento).
import { CONFIG } from './config.js';

export const normalizarCodigo = (texto) =>
  String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s/g, '');

export async function conferirCodigo(texto, resumo = CONFIG.codigoEvento) {
  const codigo = normalizarCodigo(texto);
  if (codigo === '') return false;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('crypto.subtle indisponível: a página precisa ser servida por HTTPS');
  const bytes = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(codigo)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') === resumo;
}
