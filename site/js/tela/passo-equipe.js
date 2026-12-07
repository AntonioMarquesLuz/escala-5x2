// Passo 3 do modo completo: a equipe. Cada mudança é gravada na hora; só o toque num botão mexe no desenho da tela.
import { mostraCampoDaNoite, novaPessoa, podeAdicionar, removerPessoa, validarPessoa } from '../dados/equipe.js';
import { letraDoRodizio, removerTroca, rodizioSugerido, rodizios, rotulosDosRodizios, trocarJornada, usaFolgaPreferida } from '../dados/jornadas.js';
import { LONGOS, segundaEmCurso, segundaPadrao, somarDias } from '../motor/calendario.js';
import { periodoEm } from '../motor/jornadas.js';
import { salvarCopia } from './copia.js';
import { passoAPasso } from './acesso.js';
import { confirmar, el, icone, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, marcar, marcarErro } from './horario.js';
import { textoDoErro } from './mensagens.js';

// Pessoas com os campos abertos; vale enquanto a página estiver aberta.
const abertas = new Set();

const SEM_NOME = 'informe o nome';

const ddmmaaaa = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const ERRO_TROCA = 'escolha uma segunda-feira: a troca vale a partir dela';

function textoDoDetalhe(p, jornadas, segunda) {
  const periodo = periodoEm(p, segunda);
  const j = jornadas.find((x) => x.id === periodo.jornadaId);
  return [
    p.foraDaEscala && 'fora desta escala',
    p.funcao,
    j && `${j.nome}${rodizios(j) > 1 ? ` · rodízio ${letraDoRodizio(periodo.rodizio % rodizios(j))}` : ''}`,
  ].filter(Boolean).join(' · ');
}

function montarPessoa(ctx, p) {
  const { id } = p;
  const guardada = () => ctx.dados.equipe.find((x) => x.id === id);
  // Grava e devolve a pessoa como ficou guardada (null quando a gravação não valeu).
  const alterar = (fn) => {
    const ok = ctx.mudar((d) => {
      const q = d.equipe.find((x) => x.id === id);
      if (q) fn(q, d);
      d.equipeAlteradaEm = ctx.hoje().toISOString();
    }, { redesenhar: false });
    return ok ? guardada() ?? null : null;
  };

  const nomeNoCabecalho = el('span', { class: 'nome' });
  const detalhe = el('span', { class: 'detalhe' });
  const atualizarCabecalho = () => {
    const g = guardada();
    if (!g) return;
    nomeNoCabecalho.textContent = g.nome || 'Pessoa sem nome';
    detalhe.textContent = textoDoDetalhe(g, ctx.dados.jornadas, segundaEmCurso(ctx.hoje()));
  };
  atualizarCabecalho();

  const aberta = abertas.has(id) || p.nome === '';
  const acao = el('span', { class: 'acao' }, aberta ? 'Fechar' : 'Editar');
  const cabecalho = el('button', {
    id: `cabecalho-${id}`, type: 'button', class: 'pessoa-cabecalho', 'aria-controls': `campos-${id}`, 'aria-expanded': aberta ? 'true' : 'false',
    click: () => {
      const abrir = cabecalho.getAttribute('aria-expanded') !== 'true';
      cabecalho.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      campos.hidden = !abrir;
      acao.textContent = abrir ? 'Fechar' : 'Editar';
      if (abrir) abertas.add(id); else abertas.delete(id);
    },
  }, el('span', { class: 'pessoa-texto' }, nomeNoCabecalho, detalhe), acao);

  // Nome
  const erroDoNome = el('p', { id: `nome-${id}-erro`, class: 'erro', role: 'alert' });
  const nome = el('input', {
    id: `nome-${id}`, type: 'text', autocomplete: 'off', maxlength: 60, value: p.nome,
    change: () => {
      const g = guardada();
      if (!g) return;
      if (validarPessoa({ ...g, nome: nome.value }, ctx.config).includes('nome-vazio')) {
        nome.value = g.nome; // o campo não pode contradizer o que está guardado
        erroDoNome.textContent = SEM_NOME;
        marcarErro(nome, true, erroDoNome.id);
        return;
      }
      const nova = alterar((q) => { q.nome = nome.value; });
      if (!nova) return;
      nome.value = nova.nome;
      erroDoNome.textContent = '';
      marcarErro(nome, false, erroDoNome.id);
      atualizarCabecalho();
    },
  });
  if (p.nome === '') { erroDoNome.textContent = SEM_NOME; marcarErro(nome, true, erroDoNome.id); }

  // Função
  const funcao = el('input', {
    id: `funcao-${id}`, type: 'text', autocomplete: 'off', maxlength: 40, value: p.funcao,
    change: () => {
      const nova = alterar((q) => { q.funcao = funcao.value; });
      if (!nova) return;
      funcao.value = nova.funcao;
      atualizarCabecalho();
    },
  });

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
          click: () => { abertas.add(id); ctx.mudar((d) => { removerTroca(d.equipe.find((q) => q.id === id), k); d.equipeAlteradaEm = ctx.hoje().toISOString(); }); },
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
        atualizarCabecalho();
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
      atualizarCabecalho();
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
      abertas.add(id);
      ctx.mudar((d) => { trocarJornada(d.equipe.find((q) => q.id === id), trocaData.value, trocaJornada.value, rodizio); d.equipeAlteradaEm = ctx.hoje().toISOString(); });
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

  // Dias em que não pode
  const dias = LONGOS.map((dia, i) => {
    const rotulo = marcar(`naopode-${id}-${i}`, dia, p.naoPode.includes(i), (marcado) => {
      const nova = alterar((q) => {
        const lista = new Set(q.naoPode);
        if (marcado) lista.add(i); else lista.delete(i);
        q.naoPode = [...lista].sort((a, b) => a - b);
      });
      if (nova) rotulo.querySelector('input').checked = nova.naoPode.includes(i);
    });
    return rotulo;
  });

  // À noite
  const noite = mostraCampoDaNoite(ctx.dados.loja, ctx.config) && (() => {
    const rotulo = marcar(`noite-${id}`, 'Não trabalha à noite (entre 22h e 5h)', p.naoTrabalhaNoite, (marcado) => {
      const nova = alterar((q) => { q.naoTrabalhaNoite = marcado; });
      if (nova) rotulo.querySelector('input').checked = nova.naoTrabalhaNoite;
    });
    return [rotulo, el('p', { class: 'ajuda' }, 'menor de 18 anos não pode trabalhar à noite: deixe esta opção marcada para quem tem menos de 18')];
  })();

  // Fora desta escala
  const estado = el('span', { id: `fora-${id}-estado`, class: 'estado' }, p.foraDaEscala ? 'Sim' : 'Não');
  const fora = el('input', {
    id: `fora-${id}`, type: 'checkbox', role: 'switch', checked: p.foraDaEscala,
    change: () => {
      const nova = alterar((q) => { q.foraDaEscala = fora.checked; });
      if (!nova) return;
      fora.checked = nova.foraDaEscala;
      estado.textContent = nova.foraDaEscala ? 'Sim' : 'Não';
      atualizarCabecalho();
    },
  });

  const remover = el('button', {
    id: `remover-${id}`, type: 'button', class: 'botao-secundario destrutivo',
    click: async () => {
      const g = guardada();
      const quem = g?.nome ? g.nome : 'Esta pessoa';
      const ok = await confirmar({
        titulo: 'Remover esta pessoa?',
        texto: `${quem} sai da equipe. Se já existe uma escala, será preciso gerar de novo. Não dá para desfazer.`,
        acao: 'Remover', destrutiva: true,
      });
      if (!ok) return;
      if (!ctx.mudar((d) => {
        removerPessoa(d, id);
        d.equipeAlteradaEm = ctx.hoje().toISOString();
      })) return;
      abertas.delete(id);
      document.getElementById('adicionar-pessoa')?.focus();
    },
  }, icone('lixeira'), 'Remover pessoa');

  const campos = el('div', { id: `campos-${id}`, class: 'pessoa-campos', hidden: !aberta },
    campo(`nome-${id}`, 'Nome', nome, 'campo', erroDoNome),
    campo(`funcao-${id}`, 'Função (opcional)', funcao, 'campo', el('p', { class: 'ajuda' }, 'aparece ao lado do nome na escala; exemplos: Caixa, Vendedor')),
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
    el('fieldset', { class: 'dias-nao-pode' },
      el('legend', {}, 'Dias em que não pode trabalhar (opcional)'),
      el('p', { class: 'ajuda' }, 'dias fixos da semana, por exemplo: nunca às quartas'),
      el('div', { class: 'dias' }, dias)),
    noite,
    el('label', { class: 'chave' }, el('span', {}, 'Fora desta escala'), el('span', { class: 'chave-controle' }, estado, fora)),
    el('p', { class: 'ajuda' }, 'a pessoa continua cadastrada, mas não entra na escala; use para férias e afastamentos'),
    remover);

  return el('li', { class: 'pessoa' }, cabecalho, campos);
}

// Devolve o formulário e `pendente`: usada ao sair da tela, adiciona o nome que ficou digitado (true = pode sair).
function montarEntrada(ctx) {
  const erro = el('p', { id: 'novo-nome-erro', class: 'erro', role: 'alert' });
  const nome = el('input', { id: 'novo-nome', type: 'text', autocomplete: 'off', maxlength: 60 });
  const tentar = () => {
    erro.textContent = '';
    marcarErro(nome, false, erro.id);
    const mostrarBotao = () => document.getElementById('adicionar-pessoa')?.scrollIntoView({ block: 'nearest' });
    if (!podeAdicionar(ctx.dados.equipe, ctx.config)) {
      erro.textContent = textoDoErro('equipe-acima-do-limite', ctx.config);
      nome.setAttribute('aria-describedby', erro.id);
      mostrarBotao();
      return false;
    }
    const nova = { ...novaPessoa(ctx.dados.equipe, ctx.dados.jornadas), nome: nome.value };
    if (validarPessoa(nova, ctx.config).includes('nome-vazio')) {
      erro.textContent = SEM_NOME;
      marcarErro(nome, true, erro.id);
      nome.focus();
      mostrarBotao();
      return false;
    }
    const ok = ctx.mudar((d) => {
      d.equipe.push(nova);
      d.equipeAlteradaEm = ctx.hoje().toISOString();
    });
    if (!ok) return false;
    document.getElementById('novo-nome')?.focus({ preventScroll: true });
    mostrarBotao();
    return true;
  };
  const form = el('form', { id: 'nova-pessoa', submit: (e) => { e.preventDefault(); tentar(); } },
    campo('novo-nome', 'Nome da nova pessoa', nome, 'campo', erro),
    el('button', { id: 'adicionar-pessoa', type: 'submit', class: 'botao-secundario' }, 'Adicionar pessoa'));
  return [form, () => nome.value.trim() === '' || tentar()];
}

function montarDestaque(ctx) {
  const { ios, atalho } = ctx.aparelho;
  return el('section', { class: 'destaque' },
    el('h2', {}, 'Não perca a equipe'),
    !ios && !atalho && el('p', {}, 'Adicione a ferramenta à tela inicial do aparelho: ela abre como um aplicativo e os dados ficam mais protegidos.'),
    !ios && !atalho && passoAPasso(ctx.aparelho),
    el('p', {}, 'Salve uma cópia: é um arquivo com a loja, a equipe e a escala, para abrir em outro aparelho ou se os dados sumirem deste.'),
    el('button', { id: 'salvar-copia', type: 'button', class: 'botao-secundario', click: () => salvarCopia(ctx) }, 'Salvar cópia'));
}

export function montar(ctx) {
  const equipe = ctx.dados.equipe;
  const [entrada, pendente] = montarEntrada(ctx);
  return [
    indicadorDePassos(ctx, '#/equipe', pendente),
    el('h1', {}, 'Equipe'),
    el('p', {}, 'Cadastre quem trabalha na loja. Cada pessoa entra na primeira jornada da lista e sem restrição; toque em “Editar” para mudar a jornada, as folgas e o resto.'),
    equipe.length === 0
      ? el('p', { class: 'ajuda' }, 'Nenhuma pessoa cadastrada ainda.')
      : el('ul', { class: 'equipe' }, equipe.map((p) => montarPessoa(ctx, p))),
    entrada,
    equipe.length > 0 && montarDestaque(ctx),
    el('div', { class: 'acoes' },
      el('button', { id: 'continuar', type: 'button', class: 'botao-primario', click: () => { if (pendente()) ctx.ir('#/escala'); } }, 'Continuar para a escala')),
    voltarAoInicio(ctx, pendente),
  ].filter(Boolean);
}
