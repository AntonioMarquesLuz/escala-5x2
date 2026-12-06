// Atalho do iPhone: as imagens das 4 semanas (e a folha do contador) num só compartilhar.
// O iOS só abre o compartilhar perto do toque; por isso as imagens são desenhadas antes, assim que a escala está pronta.
import { CONFIG } from '../config.js';
import { montarSemana } from '../motor/apresentacao.js';
import { folhaDaSemana, larguraAproximada, partirEmPartes } from './folha.js';
import { folhaDoContador } from './folha-contador.js';
import { desenharFolha, desenharFolhaDoContador, medidaDaImagem, prepararImagem } from './imagem-escala.js';

/** O que vai no envio, em ordem: a folha do contador (se pedida) e as partes das 4 semanas.
 * `medir` deve ser a mesma medida do desenho, senão uma parte pode não caber na folha. */
export function itensDoEnvio(dados, { comContador }, config = CONFIG, medir = larguraAproximada) {
  const entradas = { loja: dados.loja, equipe: dados.equipe, opcoes: dados.opcoes };
  const nome = dados.loja.nome || 'Loja';
  const semanas = Array.from({ length: config.limites.semanas }, (_, s) =>
    partirEmPartes(folhaDaSemana(nome, montarSemana(entradas, dados.escala.turnos, s, config), s, config), medir)
      .map((folha, i) => ({ desenhar: desenharFolha, folha, arquivo: `escala-semana-${s + 1}${i ? `-parte-${i + 1}` : ''}.png` })));
  const contador = comContador ? [{ desenhar: desenharFolhaDoContador, folha: folhaDoContador(dados, config), arquivo: 'folha-contador.png' }] : [];
  return [...contador, ...semanas.flat()];
}

const pausa = () => new Promise((pronto) => setTimeout(pronto));

/** Começa a desenhar na hora, um canvas por vez. `itens` pode ser uma Promise dos itens. */
export function prepararEnvio(itens, titulo) {
  const pronto = (async () => {
    const arquivos = [];
    for (const { desenhar, folha, arquivo } of await itens) {
      await pausa(); // entre um desenho e outro, a página responde ao toque
      const canvas = document.createElement('canvas');
      desenhar(canvas, folha);
      const blob = await new Promise((pronto) => canvas.toBlob(pronto, 'image/png'));
      canvas.width = canvas.height = 0; // a memória de canvas do iPhone é curta: libera antes do próximo
      if (!blob) return null;
      arquivos.push(new File([blob], arquivo, { type: 'image/png' }));
    }
    return arquivos;
  })().catch(() => null);

  return {
    pronto,
    /** @returns {Promise<'compartilhada' | 'cancelada' | 'recusada'>} */
    async compartilhar() {
      const files = await pronto;
      try {
        if (!files || !navigator.canShare?.({ files })) return 'recusada';
        await navigator.share({ files, title: titulo });
        return 'compartilhada';
      } catch (e) {
        return e?.name === 'AbortError' ? 'cancelada' : 'recusada';
      }
    },
    /** Mostra as imagens do envio uma abaixo da outra, para imprimir de lá. Devolve false quando elas não saíram. */
    async abrirParaImprimir(alt) {
      const files = await pronto;
      if (!files) return false;
      let caixa = document.getElementById('imagens-prontas');
      if (!caixa) {
        caixa = document.createElement('div');
        caixa.id = 'imagens-prontas';
        document.getElementById('tela').append(caixa);
      }
      for (const img of caixa.children) URL.revokeObjectURL(img.src);
      caixa.replaceChildren(...files.map((f, i) => {
        const img = document.createElement('img');
        img.alt = files.length > 1 ? `${alt}, imagem ${i + 1} de ${files.length}` : alt;
        img.src = URL.createObjectURL(f);
        return img;
      }));
      caixa.scrollIntoView({ block: 'start' });
      return true;
    },
  };
}

const ultimos = {}; // por comContador: { dados, envio }

/** O envio da escala em `dados`; o mesmo enquanto os dados forem os mesmos (cada mudança grava um objeto novo). */
export function envioDaEscala(dados, comContador, config = CONFIG) {
  const u = ultimos[comContador];
  if (u?.dados === dados) return u.envio;
  // a divisão mede no canvas, com a Sora carregada: a mesma régua do desenho
  const itens = prepararImagem().then(() => itensDoEnvio(dados, { comContador }, config, medidaDaImagem()));
  const envio = prepararEnvio(itens, comContador ? 'Folha para o contador' : 'Escala');
  ultimos[comContador] = { dados, envio };
  return envio;
}
