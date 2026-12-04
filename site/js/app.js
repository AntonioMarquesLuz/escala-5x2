import { VERSAO } from './versao.js';
import { iniciarAtualizacao } from './atualizacao.js';
import { amostra } from './saidas/amostra.js';
import { partirEmPartes } from './saidas/folha.js';
import { prepararImagem, compartilharFolha, abrirParaImprimir } from './saidas/imagem-escala.js';

document.getElementById('versao').textContent = VERSAO;

const aviso = document.getElementById('aviso-versao');
aviso.textContent = 'Nova versão disponível, toque para atualizar'; // Tarefa 6: vai para CONFIG.textos

iniciarAtualizacao({
  aoAcharVersaoNova: (_n, atualizarAgora) => {
    aviso.hidden = false;
    aviso.addEventListener('click', atualizarAgora); // mesma função: ouvir de novo não duplica
  },
  antesDeRecarregar: () => {}, // Tarefa 7 guarda aqui o passo e a semana
});

prepararImagem();

// Botões temporários de teste da impressão por imagem; saem na Tarefa 20.
const tela = document.getElementById('tela');
const estado = document.createElement('p');
estado.setAttribute('role', 'status');
const botao = (rotulo, aoTocar, classe = 'botao-secundario') => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = classe; b.textContent = rotulo; b.addEventListener('click', aoTocar);
  tela.append(b);
  return b;
};
let ultima = null;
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
botao('Testar impressão (6 pessoas)', testar(6));
botao('Testar impressão (25 pessoas)', testar(25));
tela.append(estado);
