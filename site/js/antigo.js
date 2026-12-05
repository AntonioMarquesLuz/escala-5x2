// Script clássico, em ES5: precisa rodar mesmo num navegador velho demais para a ferramenta, que sem ele ficaria em "Carregando…" para sempre.
// Quem não tem structuredClone (iOS 11 a 15.3, Chrome 61 a 97) roda os módulos, mas js/app.js para logo na partida (primeira linha da "Partida"), antes de escrever na tela: esta frase fica à vista. Quem nem entende módulos também fica com ela.
(function () {
  if (typeof structuredClone === 'function') return;
  var texto = document.querySelector('#tela p');
  if (texto) texto.textContent = 'Este navegador é antigo demais para abrir a ferramenta. Atualize o sistema do celular ou abra a ferramenta em outro aparelho.';
})();
