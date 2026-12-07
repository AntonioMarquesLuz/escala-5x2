// O ajuste manual de um dia: um <dialog> que troca folga e trabalho e muda entrada, saída e almoço.
// O rascunho vive só enquanto o diálogo está aberto; nada é gravado antes de "Salvar".
import { gradeDoAjuste, mudarTurno, rascunhoDoDia, virarFolga } from '../dados/ajuste.js';
import { rotuloDoDia } from '../motor/calendario.js';
import { hhmm } from '../motor/tempo.js';
import { situacaoDaEscala } from '../dados/situacao.js';
import { el } from './dom.js';
import { campoHora, lerHora, marcar, marcarErro } from './horario.js';
import { textoDoArredondamento, textoDoErro, textoDosErrosNovos } from './mensagens.js';

const chaveDoAchado = (a) => [a.regra, a.semana, a.dia, a.pessoaId].join('|');
/** Os erros de `depois` que `antes` não tinha: o que o ajuste acabou de criar. */
export function errosNovos(antes, depois) {
  const tinha = new Set(antes.filter((a) => a.nivel === 'erro').map(chaveDoAchado));
  return depois.filter((a) => a.nivel === 'erro' && !tinha.has(chaveDoAchado(a)));
}

export function abrirAjuste(ctx, pessoaId, dia) {
  const dados = ctx.dados, { config } = ctx, { noiteInicio, noiteFim } = config.limites;
  const grade = gradeDoAjuste(dados.loja, config);   // a mesma nos três campos de hora e em mudarTurno
  const pessoa = dados.equipe.find((p) => p.id === pessoaId);
  const r = rascunhoDoDia(dados, pessoaId, dia, config);
  const tinhaTurno = r.trabalha;
  let mudou = false;
  const { longo, data } = rotuloDoDia(dados.opcoes.primeiraSemana, dia);

  const msg = el('p', { id: 'ajuste-msg', class: 'erro', role: 'alert' });
  const nota = el('p', { id: 'ajuste-nota', class: 'ajuda', role: 'status' });
  const fechamento = dados.loja.almocos[dia % 7].fechaAlmoco;

  // cada campo de hora: o rascunho que ele mostra e como gravá-lo
  const horas = [];
  const hora = (id, rotulo, ler, gravar, ...extra) => {
    const no = campoHora(id, rotulo, ler(), (input, terminou) => mudarHora(input, ler, gravar, terminou), grade, ...extra);
    horas.push({ input: no.querySelector('input'), ler, gravar });
    return no;
  };
  // "(dia seguinte)" ao lado da hora que, no turno aceito, cai depois da 0h do dia do turno
  const ajuda = (id) => el('p', { id, class: 'ajuda' });
  const seguintes = [[ajuda('ajuste-saida-ajuda'), (t) => t.fim],
    [ajuda('ajuste-almoco-inicio-ajuda'), (t) => t.intervalo?.inicio], [ajuda('ajuste-almoco-fim-ajuda'), (t) => t.intervalo?.fim]];
  const pedir = () => (r.trabalha ? mudarTurno(dados, pessoaId, dia, { inicio: r.inicio, fim: r.fim, intervalo: r.comAlmoco ? r.almoco : null }, config) : null);
  function mostrarDiaSeguinte(res) {
    const t = res?.ok ? res.dados.escala.turnos.find((x) => x.pessoaId === pessoaId && x.dia === dia) : null;
    for (const [no, doTurno] of seguintes) no.textContent = t && doTurno(t) >= 1440 ? '(dia seguinte)' : '';
  }

  function verificar() {
    for (const { input } of horas) marcarErro(input, false, 'ajuste-msg');
    msg.textContent = '';
    const res = pedir();
    mostrarDiaSeguinte(res);
    if (!res) return null;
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
    const x = lerHora(input, ler(), terminou, config, grade);
    if (x === null) return;
    // a entrada fica no dia do turno, como a abertura no passo Loja
    if (config.noturno && input.id === 'ajuste-entrada' && x.valor === 1440) x.valor = 1440 - grade;
    gravar(x.valor); mudou = true;
    if (input.value !== hhmm(x.valor)) input.value = hhmm(x.valor);
    nota.textContent = x.mudou ? textoDoArredondamento(x.valor, grade) : '';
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
  const saida = hora('ajuste-saida', 'Saída', () => r.fim, (v) => { r.fim = v; }, seguintes[0][0]);
  const almocoHoras = el('div', { id: 'ajuste-almoco-horas', class: 'horas', hidden: !r.comAlmoco },
    hora('ajuste-almoco-inicio', 'Almoço: início', () => r.almoco.inicio, (v) => { r.almoco.inicio = v; }, seguintes[1][0]),
    hora('ajuste-almoco-fim', 'Almoço: fim', () => r.almoco.fim, (v) => { r.almoco.fim = v; }, seguintes[2][0]));
  mostrarDiaSeguinte(pedir());
  const painel = el('div', { id: 'ajuste-horas', hidden: !r.trabalha },
    el('div', { class: 'horas' }, entrada, saida),
    marcar('ajuste-almoco', 'Tem almoço', r.comAlmoco, (v) => { r.comAlmoco = v; mudou = true; almocoHoras.hidden = !v; verificar(); }),
    almocoHoras,
    fechamento !== null && el('p', { id: 'ajuste-fechamento', class: 'ajuda' },
      `A loja fecha para o almoço das ${hhmm(fechamento.inicio)} às ${hhmm(fechamento.fim)}: quem trabalha antes e depois desse horário almoça no fechamento.`));

  // grava a escala ajustada; se ela passou a ter erro, o aviso diz qual (o diálogo fecha mesmo assim)
  function gravar(escala) {
    const antes = situacaoDaEscala(dados, ctx.hoje(), config).achados;
    if (!ctx.mudar((d) => { d.escala = escala; })) return;
    const novos = errosNovos(antes, situacaoDaEscala(ctx.dados, ctx.hoje(), config).achados);
    const { loja, equipe, opcoes, jornadas } = ctx.dados;
    if (novos.length > 0) ctx.avisar(textoDosErrosNovos(novos, { loja, equipe, opcoes, jornadas }, config), 'erro');
  }

  function salvar() {
    if (r.trabalha) for (const h of horas) if (!h.input.closest('[hidden]')) mudarHora(h.input, h.ler, h.gravar, true);
    if (!mudou) return dialogo.close();
    if (ctx.dados !== dados) {
      ctx.avisar('os dados mudaram em outra janela; confira e repita a alteração', 'aviso');
      return dialogo.close();
    }
    if (!r.trabalha) {
      if (tinhaTurno) gravar(virarFolga(dados, pessoaId, dia).escala);
      return dialogo.close();
    }
    const res = verificar();
    if (!res.ok) {
      // sem rolar ao focar: a rolagem do foco pode deixar a mensagem fora da vista; a seguinte a traz para o meio
      horas.find((h) => h.input.hasAttribute('aria-invalid'))?.input.focus({ preventScroll: true });
      msg.scrollIntoView({ block: 'center' });
      return undefined;
    }
    gravar(res.dados.escala);
    return dialogo.close();
  }

  const dialogo = el('dialog', { id: 'ajuste', class: 'confirmacao ajuste', 'aria-labelledby': 'ajuste-titulo', 'aria-describedby': 'ajuste-quem' },
    el('h2', { id: 'ajuste-titulo' }, 'Ajustar o dia'),
    el('p', { id: 'ajuste-quem' }, `${pessoa.nome || 'Pessoa sem nome'} · ${longo}, ${data}`),
    el('label', { class: 'chave' }, el('span', {}, 'Trabalha neste dia'), el('span', { class: 'chave-controle' }, estado, trabalha)),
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
