// Sinais do navegador: iPhone/iPad, Safari, atalho da tela inicial, navegador embutido em outro app.
export function detectar({ userAgent = '', maxTouchPoints = 0, standalone = false, displayStandalone = false } = {}) {
  const ios = /iPhone|iPod|iPad/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1);   // iPad se diz Mac
  return {
    ios,
    safari: ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent),
    atalho: Boolean(standalone || displayStandalone),
    embutido: /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|; wv\)/.test(userAgent),
  };
}

export function aparelhoAtual() {
  const nav = globalThis.navigator;
  return detectar({
    userAgent: nav?.userAgent, maxTouchPoints: nav?.maxTouchPoints,
    standalone: nav?.standalone === true,
    displayStandalone: globalThis.matchMedia?.('(display-mode: standalone)').matches === true,
  });
}
