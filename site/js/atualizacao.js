import { VERSAO } from './versao.js';

// Mecanismo provado em iPhone e Android (experimentos/teste-atalho-iphone), com três acréscimos:
// antesDeRecarregar, espera de campo em uso e atualizarAgora.
export function iniciarAtualizacao({ aoAcharVersaoNova, antesDeRecarregar, dadosSoNaMemoria = () => false }) {
  if (!('serviceWorker' in navigator)) return;
  const tinhaControle = !!navigator.serviceWorker.controller;
  let registro = null;
  let recarregou = false;

  // pergunta aberta (confirmação, ajuste) também segura: fechá-la dispara focusout e a conferência volta
  const campoEmUso = () => !!document.activeElement?.matches('input, select, textarea') || !!document.querySelector('dialog[open]');

  function recarregar() {
    if (recarregou) return;
    recarregou = true;
    antesDeRecarregar();
    location.reload();
  }
  // Não derruba quem está digitando: espera o campo perder o foco (e confere de novo, se o foco passou a outro campo).
  function recarregarQuandoLivre() {
    if (dadosSoNaMemoria()) return; // recarregar apagaria os dados; o botão de atualizar fica para quando a pessoa salvar a cópia
    if (!campoEmUso()) { recarregar(); return; }
    document.addEventListener('focusout', () => setTimeout(recarregarQuandoLivre), { once: true });
  }

  function atualizarAgora() {
    registro?.update().catch(() => {});
    setTimeout(recarregar, 5000); // se a versão nova assumir antes, controllerchange já recarregou
  }

  function procurarVersao() {
    // arquivo pequeno, buscado sem a memória do navegador
    fetch('versao.json?t=' + Date.now(), { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        if (!Number.isInteger(j.versao) || j.versao <= VERSAO) return;
        aoAcharVersaoNova(j.versao, atualizarAgora);
        registro?.update().catch(() => {});
      })
      .catch(() => {}); // sem internet: segue com a versão guardada
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (tinhaControle) recarregarQuandoLivre(); // primeira instalação não é atualização
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') procurarVersao();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then((r) => { registro = r; return navigator.serviceWorker.ready; })
    .then(procurarVersao)
    .catch(() => {}); // sem service worker a ferramenta continua funcionando, só não abre sem internet
}
