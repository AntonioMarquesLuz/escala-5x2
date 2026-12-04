// temporário; sai na Tarefa 20
// Teste da impressão por imagem, usado no iPhone real (no atalho não há barra de endereço).
import { amostra } from '../saidas/amostra.js';
import { partirEmPartes } from '../saidas/folha.js';
import { compartilharFolha, abrirParaImprimir } from '../saidas/imagem-escala.js';
import { el, voltarAoInicio } from './dom.js';

export function montar(ctx) {
  const estado = el('p', { role: 'status' });
  let ultima = null;
  const botao = (rotulo, aoTocar) => el('button', { type: 'button', class: 'botao-secundario', click: aoTocar }, rotulo);
  const abrir = botao('Abrir para imprimir', () => abrirParaImprimir(ultima));
  abrir.hidden = true;

  function testar(pessoas) {
    const partes = partirEmPartes(amostra(pessoas));
    let proxima = 0; // um toque por parte
    return async () => {
      ultima = partes[proxima];
      const rotulo = ultima.parte ? ` (parte ${ultima.parte.n} de ${ultima.parte.de})` : '';
      const resultado = await compartilharFolha(ultima);
      abrir.hidden = resultado !== 'recusada';
      estado.textContent = { compartilhada: 'Folha de compartilhar aberta', cancelada: 'Cancelado', recusada: 'O aparelho recusou compartilhar' }[resultado] + rotulo + '.';
      if (resultado === 'compartilhada') proxima = (proxima + 1) % partes.length;
    };
  }

  return [
    el('h1', {}, 'Teste de impressão'),
    el('div', { class: 'acoes' }, abrir, botao('Testar impressão (6 pessoas)', testar(6)), botao('Testar impressão (25 pessoas)', testar(25))),
    estado,
    voltarAoInicio(ctx),
  ];
}
