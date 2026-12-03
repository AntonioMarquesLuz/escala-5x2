import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site');

export function listarArquivosDoSite() {
  return readdirSync(RAIZ, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(RAIZ.length + 1).replaceAll('\\', '/'))
    .sort();
}

export function lerBytes(relativo) {
  return readFileSync(join(RAIZ, relativo));
}

export function lerTexto(relativo) {
  return lerBytes(relativo).toString('utf8');
}
