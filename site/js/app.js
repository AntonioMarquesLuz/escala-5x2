import { VERSAO } from './versao.js';
import { iniciarAtualizacao } from './atualizacao.js';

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
