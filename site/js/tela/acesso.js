// Entrada no modo completo: decide se a pessoa entra e, se não, o que mostrar no lugar da tela.
import { conferirCodigo } from '../acesso.js';
import { el, voltarAoInicio } from './dom.js';

/** Nesta ordem: navegador embutido, iPhone fora do Safari, iPhone fora do atalho, sem código. */
export function decidirEntrada({ aparelho, liberado }) {
  if (aparelho.embutido) return 'abrir-no-navegador';
  if (aparelho.ios && !aparelho.safari) return 'abrir-no-safari';
  if (aparelho.ios && !aparelho.atalho) return 'passo-a-passo';
  if (!liberado) return 'pedir-codigo';
  return 'entrar';
}

export function passoAPasso(aparelho) {
  const passos = aparelho.ios ? [
    'Toque no botão Compartilhar do Safari (o quadrado com a seta para cima).',
    'Role a lista e toque em “Adicionar à Tela de Início”.',
    'Toque em “Adicionar”.',
    'Feche o Safari e abra a ferramenta pelo ícone novo, na Tela de Início.',
  ] : [
    'Toque no menu do navegador (os três pontinhos).',
    'Toque em “Instalar aplicativo” (em alguns aparelhos, “Adicionar à tela inicial”).',
    'Abra a ferramenta pelo ícone novo.',
  ];
  return el('ol', { class: 'passos' }, passos.map((p) => el('li', {}, p)));
}

function pedirCodigo(ctx, aoEntrar) {
  const erro = el('p', { id: 'codigo-erro', class: 'erro', role: 'alert' });
  const campo = el('input', {
    id: 'codigo', type: 'text', autocapitalize: 'none', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false',
  });
  const recusar = (texto) => {
    erro.textContent = texto;
    campo.setAttribute('aria-invalid', 'true');
    campo.setAttribute('aria-describedby', 'codigo-erro');
    campo.focus();
  };
  let conferindo = false;
  async function enviar(e) {
    e.preventDefault();
    if (conferindo) return;
    conferindo = true;
    erro.textContent = '';   // o mesmo texto escrito de novo vira uma mudança que o leitor de tela anuncia
    try {
      let confere;
      try {
        confere = await conferirCodigo(campo.value);
      } catch {
        recusar('Não foi possível conferir o código: esta página não está em conexão segura. Abra a ferramenta pelo endereço oficial.');
        return;
      }
      if (confere) { ctx.armazenamento.liberar(); aoEntrar(); return; }
      recusar('Código não confere. Veja se digitou como recebeu e tente de novo.');
    } finally { conferindo = false; }
  }
  return [
    el('h1', {}, 'Código do evento'),
    el('p', {}, 'Para montar a escala da sua equipe, digite o código que você recebeu no evento. Ele é pedido só na primeira vez neste aparelho.'),
    el('form', { submit: enviar },
      el('div', { class: 'campo' }, el('label', { for: 'codigo' }, 'Código do evento'), campo, erro),
      el('button', { type: 'submit', class: 'botao-primario' }, 'Entrar')),
  ];
}

const endereco = () => el('p', { class: 'endereco' }, location.host);

export function montarEntrada(ctx, decisao, aoEntrar) {
  let corpo;
  if (decisao === 'pedir-codigo') corpo = pedirCodigo(ctx, aoEntrar);
  else if (decisao === 'passo-a-passo') corpo = [
    el('h1', {}, 'Adicione à Tela de Início'),
    el('p', {}, 'No iPhone, a escala da equipe fica guardada só no atalho da Tela de Início. Por isso o cadastro e a cópia só abrem por ele.'),
    passoAPasso(ctx.aparelho),
    el('p', {}, 'A simulação rápida funciona aqui mesmo, no Safari.'),
    el('button', { id: 'simular', type: 'button', class: 'botao-secundario', click: () => ctx.ir('#/simular') }, 'Simular rápido'),
  ];
  else if (decisao === 'abrir-no-safari') corpo = [
    el('h1', {}, 'Abra no Safari'),
    el('p', {}, 'No iPhone e no iPad, a escala da equipe só funciona pelo Safari. Abra o Safari e digite este endereço:'),
    endereco(),
  ];
  else corpo = [
    el('h1', {}, 'Abra no navegador do aparelho'),
    el('p', {}, 'Você abriu a ferramenta por dentro de outro aplicativo, como o WhatsApp ou o Instagram. Aqui os dados da equipe podem se perder.'),
    el('p', {}, 'Toque no menu deste aplicativo (os três pontinhos) e escolha “Abrir no navegador”. Ou abra o navegador do aparelho e digite este endereço:'),
    endereco(),
  ];
  return [...corpo, voltarAoInicio(ctx)];
}
