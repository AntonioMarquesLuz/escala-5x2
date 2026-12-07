// Ajudas de DOM das telas. Nada aqui toca o documento ao ser importado (os testes rodam sem DOM).
// Texto entra sempre por append/textContent: nome de pessoa nunca vira HTML.

export function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos ?? {})) {
    if (typeof valor === 'function') no.addEventListener(nome, valor);
    else if (valor === true) no.setAttribute(nome, '');
    else if (valor !== false && valor !== null && valor !== undefined) no.setAttribute(nome, valor);
  }
  no.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}

const tela = () => document.getElementById('tela');

export function focarTitulo() {
  const titulo = tela().querySelector('h1');
  if (titulo) { titulo.setAttribute('tabindex', '-1'); titulo.focus(); }
}

/** Navegação: troca o conteúdo, leva o foco ao título e volta ao topo. */
export function trocarTela(...nos) {
  tela().replaceChildren(...nos);
  focarTitulo();
  window.scrollTo(0, 0);
}

/** Redesenho da mesma tela: devolve o foco ao elemento de mesmo id, se houver, e não rola. */
export function redesenharTela(...nos) {
  const raiz = tela();
  const id = raiz.contains(document.activeElement) ? document.activeElement.id : '';
  raiz.replaceChildren(...nos);
  if (id) raiz.querySelector(`[id="${id}"]`)?.focus({ preventScroll: true });
}

const SVG = 'http://www.w3.org/2000/svg';
const CIRCULO = ['circle', { cx: 10, cy: 10, r: 8.25 }];
const PONTO = (cy) => ['circle', { cx: 10, cy, r: 0.9, fill: 'currentColor', stroke: 'none' }];
const FORMAS = {
  erro: [CIRCULO, ['line', { x1: 7, y1: 7, x2: 13, y2: 13 }], ['line', { x1: 13, y1: 7, x2: 7, y2: 13 }]],
  aviso: [['path', { d: 'M10 2.5 18.5 17.5H1.5Z' }], ['line', { x1: 10, y1: 8, x2: 10, y2: 12 }], PONTO(14.75)],
  info: [CIRCULO, ['line', { x1: 10, y1: 9, x2: 10, y2: 14 }], PONTO(6.25)],
  sucesso: [CIRCULO, ['polyline', { points: '6,10.5 9,13.5 14,7.5' }]],
  lixeira: [['line', { x1: 3.5, y1: 5.5, x2: 16.5, y2: 5.5 }], ['path', { d: 'M7.5 5.5V3.5h5v2' }], ['path', { d: 'M5.5 5.5l.75 11h7.5l.75-11' }],
    ['line', { x1: 8.5, y1: 8.5, x2: 8.5, y2: 13.5 }], ['line', { x1: 11.5, y1: 8.5, x2: 11.5, y2: 13.5 }]],
};

export function icone(nome) {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 20 20', class: 'icone', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  })) svg.setAttribute(k, v);
  for (const [tag, atributos] of FORMAS[nome] ?? []) {
    const forma = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(atributos)) forma.setAttribute(k, v);
    svg.append(forma);
  }
  return svg;
}

let seq = 0;

/** Pergunta num <dialog>: resolve true só pelo botão da ação; Esc, "Cancelar" e o resto dão false. */
export function confirmar({ titulo, texto, acao, destrutiva = false }) {
  return new Promise((resolve) => {
    const id = `confirmacao-${++seq}`;
    let confirmou = false;
    const dialogo = el('dialog', { class: 'confirmacao', 'aria-labelledby': id },
      el('h2', { id }, titulo),
      el('p', {}, texto),
      el('div', { class: 'acoes' },
        el('button', { type: 'button', class: 'botao-secundario', click: () => dialogo.close() }, 'Cancelar'),
        el('button', {
          type: 'button', class: destrutiva ? 'botao-secundario destrutivo' : 'botao-primario',
          click: () => { confirmou = true; dialogo.close(); },
        }, acao)));
    dialogo.addEventListener('close', () => { dialogo.remove(); resolve(confirmou); });
    document.body.append(dialogo);
    dialogo.showModal();
  });
}

/** O link "Voltar ao início" de toda tela: href real, mas navega pelo ctx (o mesmo endereço não dispararia nada). `antes` pode segurar a saída (false). */
export function voltarAoInicio(ctx, antes = () => true) {
  return el('a', { href: '#/', click: (e) => { e.preventDefault(); if (antes()) ctx.ir('#/'); } }, 'Voltar ao início');
}

const PASSOS = [['ir-loja', '#/loja', '1. Loja'], ['ir-jornadas', '#/jornadas', '2. Jornadas'], ['ir-equipe', '#/equipe', '3. Equipe'], ['ir-escala', '#/escala', '4. Escala']];

/** Os quatro passos do modo completo: deixam ir a qualquer um sem perder dado. `antes` pode segurar a saída (false). */
export function indicadorDePassos(ctx, atual, antes = () => true) {
  return el('nav', { class: 'indicador-passos', 'aria-label': 'Passos' },
    el('ol', {}, PASSOS.map(([id, rota, texto]) => el('li', {},
      el('a', {
        id, href: rota, 'aria-current': rota === atual ? 'step' : null,
        click: (e) => { e.preventDefault(); if (antes()) ctx.ir(rota); },
      }, texto)))));
}
