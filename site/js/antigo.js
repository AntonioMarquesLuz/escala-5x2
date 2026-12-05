// Script clássico, em ES5: precisa rodar mesmo num navegador velho demais para a ferramenta, que sem ele ficaria em "Carregando…" para sempre.
// Quem não tem structuredClone (iOS antes do 15.4, Chrome antes do 98) também não entende os módulos de js/app.js: um teste cobre os dois casos.
(function () {
  if (typeof structuredClone === 'function') return;
  var texto = document.querySelector('#tela p');
  if (texto) texto.textContent = 'Este navegador é antigo demais para abrir a ferramenta. Atualize o sistema do celular ou abra a ferramenta em outro aparelho.';
})();
