// Atalho do iPhone: as imagens das 4 semanas (e a folha do contador) num só compartilhar.
// O iOS só abre o compartilhar perto do toque; por isso as imagens são desenhadas antes, assim que a escala está pronta.
import { CONFIG } from '../config.js';
import { montarSemana } from '../motor/apresentacao.js';
import { folhaDaSemana, larguraAproximada, partirEmPartes } from './folha.js';
import { comoRascunho, folhaDoContador, folhasDaConferencia } from './folha-contador.js';
import { desenharFolha, desenharFolhaDoContador, medidaDaImagem, prepararImagem } from './imagem-escala.js';

/** O que vai no envio, em ordem: a folha do contador (se pedida) e as partes das 4 semanas.
 * Com `rascunho` (`{ erros, avisos }`): contador, conferência e semanas, todas marcadas, arquivos com prefixo "rascunho-".
 * `medir` deve ser a mesma medida do desenho, senão uma parte pode não caber na folha. */
export function itensDoEnvio(dados, { comContador, rascunho = null }, config = CONFIG, medir = larguraAproximada) {
  const entradas = { loja: dados.loja, equipe: dados.equipe, opcoes: dados.opcoes, jornadas: dados.jornadas };
  const nome = dados.loja.nome || 'Loja';
  const semanas = Array.from({ length: config.limites.semanas }, (_, s) =>
    partirEmPartes(folhaDaSemana(nome, montarSemana(entradas, dados.escala.turnos, s, config), s, config), medir)
      .map((folha, i) => ({ desenhar: desenharFolha, folha, arquivo: `escala-semana-${s + 1}${i ? `-parte-${i + 1}` : ''}.png` }))).flat();
  const contador = () => ({ desenhar: desenharFolhaDoContador, folha: folhaDoContador(dados, config), arquivo: 'folha-contador.png' });
  if (!rascunho) return [...(comContador ? [contador()] : []), ...semanas];
  const conferencia = folhasDaConferencia(dados, rascunho, config)
    .map((folha, i) => ({ desenhar: desenharFolhaDoContador, folha, arquivo: `conferencia-${i + 1}.png` }));
  return [contador(), ...conferencia, ...semanas].map((item) => ({ ...item, folha: comoRascunho(item.folha), arquivo: `rascunho-${item.arquivo}` }));
}

const pausa = () => new Promise((pronto) => setTimeout(pronto));

/** Começa a desenhar na hora, um canvas por vez. `itens` pode ser uma Promise dos itens.
 * Com `depoisDe`, só começa quando ela termina, ou antes, se a pessoa pedir o envio. */
export function prepararEnvio(itens, titulo, depoisDe = null) {
  let cancelado = false, pedir;
  const pedido = new Promise((r) => { pedir = r; });
  const pronto = (async () => {
    if (depoisDe) await Promise.race([depoisDe, pedido]);
    const arquivos = [];
    for (const { desenhar, folha, arquivo } of await itens) {
      if (cancelado) return null;
      await pausa(); // entre um desenho e outro, a página responde ao toque
      if (cancelado) return null;
      const canvas = document.createElement('canvas');
      desenhar(canvas, folha);
      const blob = await new Promise((pronto) => canvas.toBlob(pronto, 'image/png'));
      canvas.width = canvas.height = 0; // a memória de canvas do iPhone é curta: libera antes do próximo
      if (!blob) return null;
      arquivos.push(new File([blob], arquivo, { type: 'image/png' }));
    }
    return arquivos;
  })().catch((e) => { console.error(e); return null; });

  return {
    pronto,
    /** Para de desenhar; `pronto` dá null. Para o envio que ficou velho. */
    cancelar() { cancelado = true; },
    /** @returns {Promise<'compartilhada' | 'cancelada' | 'recusada'>} */
    async compartilhar() {
      pedir();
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
      pedir();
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

const ultimos = {}; // por comContador, e o rascunho à parte: { dados, envio }

/** O envio da escala em `dados`; o mesmo enquanto os dados forem os mesmos (cada mudança grava um objeto novo).
 * Com `rascunho` (`{ erros, avisos }` da conferência desses dados), o rascunho para o contador, guardado à parte. */
export function envioDaEscala(dados, comContador, config = CONFIG, rascunho = null) {
  const chave = rascunho ? 'rascunho' : comContador;
  const u = ultimos[chave];
  if (u?.dados === dados) return u.envio;
  u?.envio.cancelar(); // o envio velho não disputa o aparelho com o novo
  // a divisão mede no canvas, com a Sora carregada: a mesma régua do desenho
  const itens = prepararImagem().then(() => itensDoEnvio(dados, { comContador, rascunho }, config, medidaDaImagem()));
  // a folha do contador (e o rascunho) redesenha as 4 semanas: espera o Imprimir ficar pronto, para não atrasá-lo
  const escala = ultimos[false];
  const depoisDe = chave !== false && escala?.dados === dados ? escala.envio.pronto : null;
  const titulo = rascunho ? 'Rascunho para o contador' : comContador ? 'Folha para o contador' : 'Escala';
  const envio = prepararEnvio(itens, titulo, depoisDe);
  ultimos[chave] = { dados, envio };
  // o envio que não saiu do desenho não fica guardado: o próximo pedido prepara de novo
  envio.pronto.then((arquivos) => { if (!arquivos && ultimos[chave]?.envio === envio) delete ultimos[chave]; });
  return envio;
}
