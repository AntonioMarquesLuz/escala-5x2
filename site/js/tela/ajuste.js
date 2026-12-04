// O ajuste manual de um dia: um <dialog> que troca folga e trabalho e muda entrada, saída e almoço.
// O rascunho vive só enquanto o diálogo está aberto; nada é gravado antes de "Salvar".
import { mudarTurno, rascunhoDoDia, virarFolga } from '../dados/ajuste.js';
import { rotuloDoDia } from '../motor/calendario.js';
import { hhmm } from '../motor/tempo.js';
import { el } from './dom.js';
import { campoHora, lerHora, marcar, marcarErro } from './horario.js';
import { textoDoArredondamento, textoDoErro } from './mensagens.js';

export function abrirAjuste(ctx, pessoaId, dia) {
  const dados = ctx.dados, { config } = ctx, { noiteInicio, noiteFim } = config.limites;
  const pessoa = dados.equipe.find((p) => p.id === pessoaId);
  const r = rascunhoDoDia(dados, pessoaId, dia, config);
  const tinhaTurno = r.trabalha;
  let mudou = false;
  const { longo, data } = rotuloDoDia(dados.opcoes.primeiraSemana, dia);

  const msg = el('p', { id: 'ajuste-msg', class: 'erro', role: 'alert' });
  const nota = el('p', { id: 'ajuste-nota', class: 'ajuda', role: 'status' });
  const fechamento = dados.loja.fechaAlmoco;

  // cada campo de hora: o rascunho que ele mostra e como gravá-lo
  const horas = [];
  const hora = (id, rotulo, ler, gravar) => {
    const no = campoHora(id, rotulo, ler(), (input, terminou) => mudarHora(input, ler, gravar, terminou));
    horas.push({ input: no.querySelector('input'), ler, gravar });
    return no;
  };

  function verificar() {
    for (const { input } of horas) marcarErro(input, false, 'ajuste-msg');
    msg.textContent = '';
    if (!r.trabalha) return null;
    const res = mudarTurno(dados, pessoaId, dia, { inicio: r.inicio, fim: r.fim, intervalo: r.comAlmoco ? r.almoco : null }, config);
    if (res.ok) return res;
    msg.textContent = textoDoErro(res.erro, config);
    const [entrada, saida, almocoInicio, almocoFim] = horas;
    const fora = (v) => v < noiteFim || v > noiteInicio;
    const ruins = {
      'fim-antes-do-inicio': [saida],
      'intervalo-fora-do-turno': [almocoInicio, almocoFim],
      'noturno-em-breve': [fora(r.inicio) && entrada, fora(r.fim) && saida],
    }[res.erro].filter(Boolean);
    for (const { input } of ruins) marcarErro(input, true, 'ajuste-msg');
    return res;
  }

  function mudarHora(input, ler, gravar, terminou) {
    const x = lerHora(input, ler(), terminou, config);
    if (x === null) return;
    gravar(x.valor); mudou = true;
    if (input.value !== hhmm(x.valor)) input.value = hhmm(x.valor);
    nota.textContent = x.mudou ? textoDoArredondamento(x.valor) : '';
    verificar();
  }

  const estado = el('span', { id: 'ajuste-trabalha-estado', class: 'estado' }, r.trabalha ? 'Sim' : 'Não');
  const trabalha = el('input', {
    id: 'ajuste-trabalha', type: 'checkbox', role: 'switch', checked: r.trabalha,
    change: () => {
      r.trabalha = trabalha.checked; mudou = true;
      estado.textContent = r.trabalha ? 'Sim' : 'Não';
      painel.hidden = !r.trabalha;
      verificar();
    },
  });
  // criados na ordem do diálogo: `verificar` conta com ela
  const entrada = hora('ajuste-entrada', 'Entrada', () => r.inicio, (v) => { r.inicio = v; });
  const saida = hora('ajuste-saida', 'Saída', () => r.fim, (v) => { r.fim = v; });
  const almocoHoras = el('div', { id: 'ajuste-almoco-horas', class: 'horas', hidden: !r.comAlmoco },
    hora('ajuste-almoco-inicio', 'Almoço: início', () => r.almoco.inicio, (v) => { r.almoco.inicio = v; }),
    hora('ajuste-almoco-fim', 'Almoço: fim', () => r.almoco.fim, (v) => { r.almoco.fim = v; }));
  const painel = el('div', { id: 'ajuste-horas', hidden: !r.trabalha },
    el('div', { class: 'horas' }, entrada, saida),
    marcar('ajuste-almoco', 'Tem almoço', r.comAlmoco, (v) => { r.comAlmoco = v; mudou = true; almocoHoras.hidden = !v; verificar(); }),
    almocoHoras,
    fechamento !== null && el('p', { id: 'ajuste-fechamento', class: 'ajuda' },
      `A loja fecha para o almoço das ${hhmm(fechamento.inicio)} às ${hhmm(fechamento.fim)}: quem trabalha antes e depois desse horário almoça no fechamento.`));

  function salvar() {
    if (r.trabalha) for (const h of horas) if (!h.input.closest('[hidden]')) mudarHora(h.input, h.ler, h.gravar, true);
    if (!mudou) return dialogo.close();
    if (ctx.dados !== dados) {
      ctx.avisar('os dados mudaram em outra janela; confira e repita a alteração', 'aviso');
      return dialogo.close();
    }
    if (!r.trabalha) {
      if (tinhaTurno) ctx.mudar((d) => { d.escala = virarFolga(dados, pessoaId, dia).escala; });
      return dialogo.close();
    }
    const res = verificar();
    if (!res.ok) { horas.find((h) => h.input.hasAttribute('aria-invalid'))?.input.focus(); return undefined; }
    ctx.mudar((d) => { d.escala = res.dados.escala; });
    return dialogo.close();
  }

  const dialogo = el('dialog', { id: 'ajuste', class: 'confirmacao ajuste', 'aria-labelledby': 'ajuste-titulo', 'aria-describedby': 'ajuste-quem' },
    el('h2', { id: 'ajuste-titulo' }, 'Ajustar o dia'),
    el('p', { id: 'ajuste-quem' }, `${pessoa.nome || 'Pessoa sem nome'} · ${longo}, ${data}`),
    el('label', { class: 'chave' }, el('span', {}, 'Trabalha neste dia'), estado, trabalha),
    painel, msg, nota,
    // um toque no botão não tira o foco de um campo de hora: a nota do arredondamento moveria os botões; "Salvar" já lê os campos
    el('div', { class: 'acoes', mousedown: (e) => e.preventDefault() },
      el('button', { id: 'ajuste-cancelar', type: 'button', class: 'botao-secundario', click: () => dialogo.close() }, 'Cancelar'),
      el('button', { id: 'ajuste-salvar', type: 'button', class: 'botao-primario', click: salvar }, 'Salvar')));
  dialogo.addEventListener('close', () => {
    dialogo.remove();
    // depois de salvar a tela foi refeita: o nó do dia é outro, procurado agora
    [`toque-${pessoaId}-${dia}`, `celula-${pessoaId}-${dia}`].map((id) => document.getElementById(id))
      .find((no) => no && no.getClientRects().length > 0)?.focus({ preventScroll: true });
  });
  document.body.append(dialogo);
  dialogo.showModal();
}
