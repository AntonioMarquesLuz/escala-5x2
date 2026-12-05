import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerBytes, listarArquivosDoSite } from './arquivos.js';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site');
const FORA_DO_RESUMO = ['versao.json', 'js/versao.js'];
const FORA_DA_LISTA = ['sw.js', 'versao.json', 'CNAME'];
// As duas linhas do sw.js que este script reescreve: ficam fora do resumo, senão reescrevê-las mudaria o resumo.
const LINHA_DA_VERSAO = /const VERSAO = \d+;/;
const LINHA_DA_LISTA = /const ARQUIVOS = \[[^\]]*\];/;

// Caminho (barras normais), um byte zero e o conteúdo, em ordem de código: igual no Windows e no Linux.
// `ler` existe para o teste dar outro conteúdo ao sw.js.
export function resumoDoSite(ler = lerBytes) {
  const hash = createHash('sha256');
  for (const arquivo of listarArquivosDoSite().filter((a) => !FORA_DO_RESUMO.includes(a))) {
    const bytes = arquivo === 'sw.js'
      ? Buffer.from(ler(arquivo).toString('utf8').replace(LINHA_DA_VERSAO, '').replace(LINHA_DA_LISTA, ''))
      : ler(arquivo);
    hash.update(arquivo).update(Uint8Array.of(0)).update(bytes);
  }
  return hash.digest('hex');
}

function reescrever(caminho, trocas) {
  const caminhoCompleto = join(SITE, caminho);
  let texto = readFileSync(caminhoCompleto, 'utf8');
  for (const [padrao, novo] of trocas) {
    if (!padrao.test(texto)) throw new Error(`${caminho}: linha não encontrada (${padrao})`);
    texto = texto.replace(padrao, novo);
  }
  writeFileSync(caminhoCompleto, texto);
}

if (import.meta.main) {
  const guardado = JSON.parse(readFileSync(join(SITE, 'versao.json'), 'utf8'));
  const resumo = resumoDoSite();
  if (guardado.resumo === resumo) {
    console.log(`Versão ${guardado.versao}: nada mudou.`);
  } else {
    const versao = guardado.versao + 1;
    const lista = ['./', ...listarArquivosDoSite().filter((a) => !FORA_DA_LISTA.includes(a))];
    const linhaLista = `const ARQUIVOS = [${lista.map((a) => `'${a}'`).join(', ')}];`;
    reescrever('sw.js', [
      [LINHA_DA_VERSAO, `const VERSAO = ${versao};`],
      [LINHA_DA_LISTA, () => linhaLista],
    ]);
    reescrever('js/versao.js', [[/export const VERSAO = \d+;/, `export const VERSAO = ${versao};`]]);
    writeFileSync(join(SITE, 'versao.json'), JSON.stringify({ versao, resumo }, null, 2) + '\n');
    console.log(`Versão ${versao} gravada.`);
  }
}
