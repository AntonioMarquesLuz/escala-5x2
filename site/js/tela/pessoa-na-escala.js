// A pessoa na Escala: um <dialog> com a jornada, o rodízio, a folga preferida e as trocas de jornada.
// Cada mudança é gravada na hora, como no passo Equipe; ao fechar, a Escala é redesenhada (e avisa que ficou desatualizada).
import { letraDoRodizio, removerTroca, rodizioSugerido, rodizios, rotulosDosRodizios, trocarJornada, usaFolgaPreferida } from '../dados/jornadas.js';
import { LONGOS, segundaPadrao, somarDias } from '../motor/calendario.js';
import { el } from './dom.js';
import { campo, marcarErro } from './horario.js';

const ddmmaaaa = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const ERRO_TROCA = 'escolha uma segunda-feira: a troca vale a partir dela';

export function abrirPessoa(ctx, id) {
  const guardada = () => ctx.dados.equipe.find((x) => x.id === id);
  const p = guardada();
  // Grava e devolve a pessoa como ficou guardada (null quando a gravação não valeu).
  const alterar = (fn) => {
    const ok = ctx.mudar((d) => {
      const q = d.equipe.find((x) => x.id === id);
      if (q) fn(q, d);
      d.equipeAlteradaEm = ctx.hoje().toISOString();
    }, { redesenhar: false });
    return ok ? guardada() ?? null : null;
  };

  // Jornada: o seletor mexe no primeiro período; a troca a partir de uma segunda entra no histórico
  const nomeDaJornada = (jid) => ctx.dados.jornadas.find((j) => j.id === jid)?.nome ?? jid;
  const opcoesDeJornada = (selecionada) => ctx.dados.jornadas.map((j) => el('option', { value: j.id, selected: j.id === selecionada }, j.nome));
  const jornadaDe = (jid) => ctx.dados.jornadas.find((j) => j.id === jid);
  const segunda = () => ctx.dados.opcoes.primeiraSemana || segundaPadrao(ctx.hoje());
  const opcoesDeRodizio = (jid) => rotulosDosRodizios(ctx.dados, jid, id, segunda()).map((t, r) => el('option', { value: r }, t));
  const nomeComRodizio = (x) => {
    const j = jornadaDe(x.jornadaId);
    return `${nomeDaJornada(x.jornadaId)}${j && rodizios(j) > 1 ? ` (rodízio ${letraDoRodizio(x.rodizio % rodizios(j))})` : ''}`;
  };
  const historicoArea = el('div', { id: `historico-area-${id}` });
  const desenharHistorico = () => {
    const per = guardada()?.jornadas ?? [];
    historicoArea.replaceChildren(per.length < 2 ? '' : el('table', { id: `historico-${id}`, class: 'historico' },
      el('thead', {}, el('tr', {}, el('th', {}, 'De'), el('th', {}, 'Até'), el('th', {}, 'Jornada'), el('th', {}, ''))),
      el('tbody', {}, per.map((x, k) => el('tr', {},
        el('td', {}, x.desde === null ? 'início' : ddmmaaaa(x.desde)),
        el('td', {}, k + 1 < per.length ? ddmmaaaa(somarDias(per[k + 1].desde, -1)) : '—'),
        el('td', {}, nomeComRodizio(x)),
        el('td', {}, k === 0 ? '' : el('button', {
          id: `remover-troca-${id}-${k}`, type: 'button', class: 'botao-secundario',
          click: () => {
            if (!alterar((q) => removerTroca(q, k))) return;
            desenharHistorico();
            desenharFolga();
            jornada.focus(); // o botão tocado sumiu com a linha
          },
        }, 'Remover')))))));
  };
  desenharHistorico();

  // Rodízio do primeiro período: só para jornada com ciclo de mais de uma semana
  const rodizioArea = el('div', { id: `rodizio-area-${id}` });
  const desenharRodizio = () => {
    const per = guardada()?.jornadas[0];
    const j = per && jornadaDe(per.jornadaId);
    if (!j || rodizios(j) < 2) { rodizioArea.replaceChildren(); return; }
    const s = el('select', {
      id: `rodizio-${id}`,
      change: () => {
        const nova = alterar((q) => { q.jornadas[0].rodizio = Number(s.value); });
        if (!nova) return;
        s.replaceChildren(...opcoesDeRodizio(j.id)); // as contagens mudaram
        s.value = String(nova.jornadas[0].rodizio);
        desenharHistorico();
      },
    }, opcoesDeRodizio(j.id));
    s.value = String(per.rodizio % rodizios(j));
    rodizioArea.replaceChildren(campo(`rodizio-${id}`, 'Rodízio', s, 'campo',
      el('p', { class: 'ajuda' }, 'quem está em rodízios diferentes folga em dias diferentes; o sugerido é o que tem menos gente')));
  };
  desenharRodizio();
  const folgaArea = el('div', { id: `folga-area-${id}` });
  const desenharFolga = () => folgaArea.replaceChildren(...(usaFolgaPreferida(guardada(), ctx.dados.jornadas) ? [campo(`folga-${id}`, 'Folga preferida (opcional)', folga)] : []));
  const jornada = el('select', {
    id: `jornada-${id}`,
    change: () => {
      const nova = alterar((q, d) => {
        const j = d.jornadas.find((x) => x.id === jornada.value);
        Object.assign(q.jornadas[0], { jornadaId: j.id, rodizio: rodizios(j) > 1 ? rodizioSugerido(d.equipe, j, id) : 0 });
      });
      if (!nova) return;
      jornada.value = nova.jornadas[0].jornadaId;
      desenharHistorico();
      desenharRodizio();
      desenharFolga();
    },
  }, opcoesDeJornada(p.jornadas[0].jornadaId));

  const erroDaTroca = el('p', { id: `troca-${id}-erro`, class: 'erro', role: 'alert' });
  const trocaData = el('input', { id: `troca-data-${id}`, type: 'date' });
  const trocaRodizio = el('select', { id: `troca-rodizio-${id}` });
  const trocaRodizioCampo = campo(`troca-rodizio-${id}`, 'Rodízio', trocaRodizio);
  const refazerTrocaRodizio = () => {
    const j = jornadaDe(trocaJornada.value);
    trocaRodizioCampo.hidden = trocaRodizio.hidden = rodizios(j) < 2;
    trocaRodizio.replaceChildren(...(trocaRodizio.hidden ? [] : opcoesDeRodizio(j.id)));
    trocaRodizio.value = String(trocaRodizio.hidden ? 0 : rodizioSugerido(ctx.dados.equipe, j, id));
  };
  const trocaJornada = el('select', { id: `troca-jornada-${id}`, change: refazerTrocaRodizio }, opcoesDeJornada(ctx.dados.jornadas[0].id));
  trocaJornada.value = ctx.dados.jornadas[0].id;
  refazerTrocaRodizio();
  const incluirTroca = el('button', {
    id: `incluir-troca-${id}`, type: 'button', class: 'botao-secundario',
    click: () => {
      const g = guardada();
      if (!g) return;
      const rodizio = Number(trocaRodizio.value);
      erroDaTroca.textContent = trocarJornada(structuredClone(g), trocaData.value, trocaJornada.value, rodizio) ? ERRO_TROCA : '';
      marcarErro(trocaData, erroDaTroca.textContent !== '', erroDaTroca.id);
      if (erroDaTroca.textContent) return;
      if (!alterar((q) => trocarJornada(q, trocaData.value, trocaJornada.value, rodizio))) return;
      trocaData.value = '';
      refazerTrocaRodizio();
      desenharHistorico();
      desenharFolga();
    },
  }, 'Incluir troca');

  // Folga preferida (o campo só aparece para quem tem período sem ciclo)
  const folga = el('select', {
    id: `folga-${id}`,
    change: () => {
      const nova = alterar((q) => { q.folgaPreferida = folga.value === '' ? null : Number(folga.value); });
      if (nova) folga.value = nova.folgaPreferida === null ? '' : String(nova.folgaPreferida);
    },
  }, el('option', { value: '', selected: p.folgaPreferida === null }, 'Sem preferência'),
  LONGOS.map((dia, i) => el('option', { value: i, selected: p.folgaPreferida === i }, dia)));

  desenharFolga();

  const dialogo = el('dialog', { id: 'pessoa', class: 'confirmacao pessoa', 'aria-labelledby': 'pessoa-titulo' },
    el('h2', { id: 'pessoa-titulo' }, p.nome || 'Pessoa sem nome'),
    campo(`jornada-${id}`, 'Jornada', jornada, 'campo', el('p', { class: 'ajuda' }, ctx.dados.jornadas.length >= 2
      ? 'as jornadas ficam no passo 2; para mudar a partir de uma data, use "Incluir troca de jornada"'
      : 'as jornadas ficam no passo 2; com duas ou mais, dá para incluir uma troca a partir de uma data')),
    rodizioArea,
    historicoArea,
    ctx.dados.jornadas.length >= 2 && el('fieldset', { class: 'troca-jornada' },
      el('legend', {}, 'Incluir troca de jornada'),
      campo(`troca-data-${id}`, 'A partir de (uma segunda-feira)', trocaData, 'campo', erroDaTroca),
      campo(`troca-jornada-${id}`, 'Jornada', trocaJornada),
      trocaRodizioCampo,
      incluirTroca),
    folgaArea,
    el('div', { class: 'acoes' },
      el('button', { id: 'pessoa-fechar', type: 'button', class: 'botao-primario', click: () => dialogo.close() }, 'Fechar')));
  // Esc também fecha (o próprio <dialog> faz isso)
  dialogo.addEventListener('close', () => {
    dialogo.remove();
    ctx.redesenhar();
    // a tela foi refeita: o botão do nome é outro, procurado agora (o da tabela ou o do cartão, o que estiver à vista)
    const botoes = [`nome-${id}`, `nome-cartao-${id}`].map((x) => document.getElementById(x)).filter(Boolean);
    (botoes.find((b) => b.getClientRects().length > 0) ?? botoes[0])?.focus({ preventScroll: true });
  });
  document.body.append(dialogo);
  dialogo.showModal();
}
