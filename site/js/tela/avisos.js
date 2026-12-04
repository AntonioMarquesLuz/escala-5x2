// Avisos: os fixos de cada tela e o passageiro, um por vez, no #avisos (região que anuncia por voz).
import { DO_MODO_COMPLETO } from './rotas.js';
import { el, icone } from './dom.js';

const TITULO = { erro: 'Erro', aviso: 'Atenção' };

export function alerta(texto, nivel = 'info') {
  const classe = nivel === 'info' ? 'alerta' : `alerta ${nivel}`;
  return el('div', { class: classe, role: nivel === 'erro' ? 'alert' : false },
    icone(nivel),
    el('div', {}, TITULO[nivel] && el('span', { class: 'titulo' }, TITULO[nivel]), texto));
}

export function mostrarAviso(texto, nivel = 'info') {
  const regiao = document.getElementById('avisos');
  regiao.replaceChildren(alerta(texto, nivel));
  regiao.scrollIntoView({ block: 'nearest' }); // com a tela rolada, o aviso ficaria fora da vista
}

export function limparAvisos() {
  document.getElementById('avisos').replaceChildren();
}

export function avisosFixos(ctx, rota) {
  return [
    ctx.soMemoria && alerta('neste modo nada fica salvo ao fechar', 'aviso'),
    ctx.aparelho.embutido && alerta('você abriu por dentro de outro aplicativo; para não perder seus dados, abra no navegador do aparelho', 'aviso'),
    DO_MODO_COMPLETO.includes(rota) && alerta('os dados ficam só neste aparelho e neste navegador', 'info'),
  ].filter(Boolean);
}
