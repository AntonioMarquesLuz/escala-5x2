// Passo 2 do modo completo: as jornadas. Cada mudança é gravada na hora; só o toque num botão mexe no desenho da tela.
import {
  alternarFolga, avisosDaJornada, avisosDoCiclo, comCiclo, comDomingo, duplicarJornada, erroDoAlmocoFixo, excluirJornada, horasDoCiclo, lerHoras, mudarSemanasDoCiclo,
  mudarTipo, novaJornada, pessoasNaJornada, podeExcluirJornada, podeIncluirJornada, regrasDaJornada, semCiclo, usaInicioDoCiclo, validarJornada,
} from '../dados/jornadas.js';
import { opcoesDoHorario, textoDoDiaDaLoja, textoDoHorarioDaLoja } from '../dados/loja.js';
import { CURTOS, LONGOS, ehSegunda } from '../motor/calendario.js';
import { turnoDoHorario, turnoDoPlantao } from '../motor/fixos.js';
import { formatarTrabalho, hhmm } from '../motor/tempo.js';
import { confirmar, el, icone, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, campoHora, lerHora, marcar, marcarErro } from './horario.js';
import { textoDoAlmocoFixo, textoDoArredondamento } from './mensagens.js';

// Jornadas com os campos abertos; vale enquanto a página estiver aberta.
const abertas = new Set();

const SEM_NOME = 'informe o nome';
const virgula = (n) => String(n).replace('.', ',');
const quantas = (n) => (n === 1 ? '1 pessoa' : `${n} pessoas`);

function montarJornada(ctx, j) {
  const { id } = j;
  const { cargaMinH, jornadaMaxH } = ctx.config.limites;
  const guardada = () => ctx.dados.jornadas.find((x) => x.id === id);
  const alterar = (fn) => {
    const ok = ctx.mudar((d) => {
      const q = d.jornadas.find((x) => x.id === id);
      if (q) fn(q);
      d.equipeAlteradaEm = ctx.hoje().toISOString();
    }, { redesenhar: false });
    return ok ? guardada() ?? null : null;
  };

  const nomeNoCabecalho = el('span', { class: 'nome' });
  const detalhe = el('span', { class: 'detalhe' });
  const atualizarCabecalho = () => {
    const g = guardada();
    if (!g) return;
    nomeNoCabecalho.textContent = g.nome || 'Jornada sem nome';
    const pessoas = quantas(pessoasNaJornada(ctx.dados.equipe, id));
    if (g.tipo === '12x36') {
      const { inicio, fim } = turnoDoPlantao(g, ctx.config);
      detalhe.textContent = `12x36 · plantão das ${hhmm(inicio)} às ${hhmm(fim)} · ${pessoas}`;
    } else detalhe.textContent = `${g.tipo} · ${virgula(g.semanalH)}h por semana · ${pessoas}`;
  };
  atualizarCabecalho();

  const aberta = abertas.has(id) || j.nome === '';
  const acao = el('span', { class: 'acao' }, aberta ? 'Fechar' : 'Editar');
  const cabecalho = el('button', {
    id: `cabecalho-jornada-${id}`, type: 'button', class: 'pessoa-cabecalho', 'aria-controls': `campos-jornada-${id}`, 'aria-expanded': aberta ? 'true' : 'false',
    click: () => alternar(cabecalho.getAttribute('aria-expanded') !== 'true'),
  }, el('span', { class: 'pessoa-texto' }, nomeNoCabecalho, detalhe), acao);

  const alternar = (abrir) => {
    cabecalho.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    campos.hidden = !abrir;
    acao.textContent = abrir ? 'Fechar' : 'Editar';
    if (abrir) abertas.add(id); else abertas.delete(id);
    salvo.textContent = '';
  };

  // Nome
  const erroDoNome = el('p', { id: `jornada-nome-${id}-erro`, class: 'erro', role: 'alert' });
  const nome = el('input', {
    id: `jornada-nome-${id}`, type: 'text', autocomplete: 'off', maxlength: 60, value: j.nome,
    change: () => {
      const g = guardada();
      if (!g) return;
      if (validarJornada({ ...g, nome: nome.value }, ctx.config).includes('nome-vazio')) {
        nome.value = g.nome;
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
  if (j.nome === '') { erroDoNome.textContent = SEM_NOME; marcarErro(nome, true, erroDoNome.id); }

  // Horas por semana
  const erroDasHoras = el('p', { id: `jornada-horas-${id}-erro`, class: 'erro', role: 'alert' });
  const avisos = el('section', { id: `avisos-jornada-${id}`, class: 'avisos-jornada' });
  const desenharAvisos = () => {
    const g = guardada();
    if (!g) return;
    avisos.replaceChildren(
      el('h3', {}, 'Avisos legais'),
      el('ul', {},
        [...avisosDaJornada(g, ctx.dados.opcoes, ctx.config), ...avisosDoCiclo(g, ctx.dados.loja, ctx.config)].map((a) => el('li', { class: 'aviso-destaque' }, a)),
        regrasDaJornada(g, ctx.config).map((r) => el('li', {}, r))));
  };
  desenharAvisos();
  const horas = el('input', {
    id: `jornada-horas-${id}`, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: virgula(j.semanalH),
    change: () => {
      const g = guardada();
      if (!g) return;
      const n = lerHoras(horas.value, ctx.config);
      if (n === null) {
        horas.value = virgula(g.semanalH);
        erroDasHoras.textContent = `informe de ${cargaMinH} a ${jornadaMaxH} horas, inteiras ou com meia hora (ex.: 37,5)`;
        marcarErro(horas, true, erroDasHoras.id);
        return;
      }
      const nova = alterar((q) => { q.semanalH = n; });
      if (!nova) return;
      horas.value = virgula(nova.semanalH);
      erroDasHoras.textContent = '';
      marcarErro(horas, false, erroDasHoras.id);
      atualizarCabecalho();
      desenharAvisos();
    },
  });

  // Ciclo de folgas e horário fixo
  const efetiva = el('p', { id: `jornada-efetiva-${id}`, class: 'ajuda' });
  const atualizarCiclo = () => {
    const g = guardada();
    if (!g?.ciclo) return;
    efetiva.textContent = `Jornada efetiva: ${horasDoCiclo(g, ctx.dados.loja, ctx.config).map((x, s) => `semana ${s + 1} do ciclo, ${formatarTrabalho(x)}`).join('; ')}`;
    desenharAvisos();
  };

  // A grade edita uma cópia: só grava quando toda semana tem as suas folgas.
  function blocoDoCiclo() {
    const { folgasNaSemana, cicloMaxSemanas } = ctx.config.limites;
    let copia = structuredClone(j.ciclo);
    const caixas = new Map();
    const msg = el('p', { id: `ciclo-${id}-msg`, class: 'erro', role: 'status' });
    const corpo = el('tbody');
    const domingo = marcar(`jornada-domingo-${id}`, 'Folga fixa aos domingos', copia.every((x) => x.includes(6)), (m) => aplicar(comDomingo(copia, m)));
    const caixaDoDomingo = domingo.querySelector('input');
    const semanas = el('select', { id: `jornada-semanas-${id}`, change: () => aplicar(mudarSemanasDoCiclo(copia, Number(semanas.value), ctx.config), true) },
      Array.from({ length: cicloMaxSemanas }, (_, i) => el('option', { value: String(i + 1) }, String(i + 1))));
    semanas.value = String(copia.length);

    const sincronizar = () => {
      for (const [chave, caixa] of caixas) { const [s, d] = chave.split('-').map(Number); caixa.checked = Boolean(copia[s]?.includes(d)); }
      caixaDoDomingo.checked = copia.every((x) => x.includes(6));
    };
    const linhas = () => {
      caixas.clear();
      corpo.replaceChildren(...copia.map((semana, s) => el('tr', {},
        el('th', { scope: 'row' }, `Semana ${s + 1}`),
        ...CURTOS.map((_, d) => {
          const caixa = el('input', {
            id: `folga-${id}-${s}-${d}`, type: 'checkbox', checked: semana.includes(d), 'aria-label': `Semana ${s + 1}, ${LONGOS[d]}: folga`,
            change: () => {
              const nova = alternarFolga(copia, s, d, ctx.config);
              if (!nova) {
                caixa.checked = false;
                msg.textContent = `cada semana tem exatamente ${folgasNaSemana} folgas: desmarque uma antes de marcar outra`;
                return;
              }
              aplicar(nova);
            },
          });
          caixas.set(`${s}-${d}`, caixa);
          return el('td', {}, caixa);
        }))));
    };
    function aplicar(nova, refazerLinhas = false) {
      copia = nova;
      if (refazerLinhas) linhas();
      sincronizar();
      const incompleta = copia.findIndex((x) => x.length !== folgasNaSemana);
      if (incompleta >= 0) { msg.textContent = `falta marcar a ${copia[incompleta].length + 1}ª folga na semana ${incompleta + 1}`; return; }
      if (!alterar((q) => { q.ciclo = structuredClone(copia); })) return;
      msg.textContent = '';
      atualizarCiclo();
    }
    linhas();
    return el('div', { class: 'ciclo-folgas' },
      campo(`jornada-semanas-${id}`, 'Semanas no ciclo', semanas),
      domingo,
      el('table', { class: 'grade-ciclo' },
        el('caption', {}, 'Folgas de cada semana'),
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Semana'), CURTOS.map((c) => el('th', { scope: 'col' }, c)))),
        corpo),
      msg);
  }

  // Horário fixo: o mesmo nos 7 dias ou um por dia; o almoço é o da loja, ou um horário fixo, se marcado.
  const TODOS = [0, 1, 2, 3, 4, 5, 6];
  function blocoDoHorario() {
    const { depoisDaMeiaNoite, minimo, maximo } = opcoesDoHorario(ctx.config);
    const { gradeMin } = ctx.config.limites;
    const raiz = el('div', { class: 'horario-fixo' });
    const msg = el('p', { id: `jornada-horario-${id}-msg`, class: 'erro', role: 'alert' });
    const refs = [], refsAlmoco = [];
    const sincronizar = () => {
      const g = guardada();
      if (!g?.horario) return;
      for (const { input, dia, parte } of refs) { const v = hhmm(g.horario[dia][parte]); if (input.value !== v) input.value = v; }
      for (const { input, dia, parte } of refsAlmoco) { const a = g.horario[dia].almoco; if (a && input.value !== hhmm(a[parte])) input.value = hhmm(a[parte]); }
    };
    const textoDoAlmoco = (e) => textoDoAlmocoFixo(e, ctx.config);
    // Entrada ou saída que deixam o almoço fixo inválido: mostra o erro e mantém o almoço.
    function erroDosAlmocos(dias) {
      for (const d of dias) {
        const e = erroDoAlmocoFixo(guardada().horario[d], ctx.config);
        if (!e) continue;
        msg.textContent = textoDoAlmoco(e);
        for (const r of refsAlmoco) marcarErro(r.input, r.dia === d, msg.id);
        return;
      }
      for (const r of refsAlmoco) marcarErro(r.input, false, msg.id);
    }
    function mudar(dias, parte, input, terminou) {
      const g = guardada();
      if (!g?.horario) return;
      const antigo = g.horario[dias[0]][parte];
      const r = lerHora(input, antigo, terminou, ctx.config);
      if (!r) return;
      if (!depoisDaMeiaNoite && (r.valor < minimo || r.valor > maximo)) {
        if (!terminou) return;
        input.value = hhmm(antigo);
        msg.textContent = ctx.config.textos.noturnoEmBreve;
        marcarErro(input, true, msg.id);
        return;
      }
      const v = parte === 'inicio' ? Math.min(r.valor, 1440 - gradeMin) : r.valor;
      const nova = alterar((q) => {
        for (const i of dias) {
          const h = q.horario[i];
          h[parte] = v;
          const f = h.fim % 1440;
          h.fim = f <= h.inicio ? f + 1440 : f; // saída até a entrada: já é do dia seguinte
        }
      });
      if (!nova) return;
      msg.textContent = r.mudou ? textoDoArredondamento(r.valor) : '';
      for (const ref of refs) marcarErro(ref.input, false, msg.id);
      sincronizar();
      erroDosAlmocos(TODOS);
      atualizarCiclo();
    }
    const hora = (dias, parte, idDoCampo, rotulo, idAjuda) => {
      const no = campoHora(idDoCampo, rotulo, guardada().horario[dias[0]][parte], (input, terminou) => mudar(dias, parte, input, terminou));
      const input = no.querySelector('input');
      if (idAjuda) { input.setAttribute('data-ajuda', idAjuda); input.setAttribute('aria-describedby', idAjuda); }
      refs.push({ input, dia: dias[0], parte });
      return no;
    };
    function mudarAlmoco(dias, parte, input, terminou) {
      const g = guardada(), h = g?.horario?.[dias[0]];
      if (!h?.almoco) return;
      if (input.value === hhmm(h.almoco[parte])) { // digitou de volta o valor gravado: o erro dele passou
        msg.textContent = '';
        marcarErro(input, false, msg.id);
        erroDosAlmocos(TODOS);
        return;
      }
      const r = lerHora(input, h.almoco[parte], terminou, ctx.config);
      if (!r) return;
      let v = r.valor; // depois da meia-noite, como a saída
      if (parte === 'inicio' ? v < h.inicio : v <= h.almoco.inicio) v += 1440;
      // "Almoço das" move o almoço inteiro: a duração fica
      const novo = parte === 'inicio' ? { inicio: v, fim: v + h.almoco.fim - h.almoco.inicio } : { ...h.almoco, fim: v };
      const erro = erroDoAlmocoFixo({ ...h, almoco: novo }, ctx.config);
      if (erro) {
        msg.textContent = textoDoAlmoco(erro);
        marcarErro(input, true, msg.id);
        return;
      }
      if (!alterar((q) => { for (const i of dias) q.horario[i].almoco = { ...novo }; })) return;
      msg.textContent = r.mudou ? textoDoArredondamento(r.valor) : '';
      sincronizar();
      erroDosAlmocos(TODOS); // outro dia pode continuar inválido
      atualizarCiclo();
    }
    const horaDoAlmoco = (dias, parte, idDoCampo, rotulo) => {
      const no = campoHora(idDoCampo, rotulo, guardada().horario[dias[0]].almoco[parte], (input, terminou) => mudarAlmoco(dias, parte, input, terminou));
      refsAlmoco.push({ input: no.querySelector('input'), dia: dias[0], parte });
      return no;
    };
    function desenhar() {
      const mesmo = !guardada().horarioPorDia, todos = TODOS;
      refs.length = 0; refsAlmoco.length = 0;
      const fixo = guardada().horario.some((h) => h.almoco);
      const almoco = (dias, sufixo) => (guardada().horario[dias[0]].almoco ? [el('div', { class: 'horas' },
        horaDoAlmoco(dias, 'inicio', `jornada-almoco-inicio-${id}${sufixo}`, 'Almoço das'), horaDoAlmoco(dias, 'fim', `jornada-almoco-fim-${id}${sufixo}`, 'até'))] : []);
      raiz.replaceChildren(
        el('p', { class: 'ajuda' }, 'Horário fixo: a pessoa entra e sai nestas horas; o almoço é o da loja em cada dia, ou um horário fixo, se marcado abaixo'),
        marcar(`jornada-mesmo-horario-${id}`, 'Mesmo horário todos os dias', mesmo, (liga) => {
          alterar((q) => {
            q.horarioPorDia = !liga;
            if (liga) q.horario = q.horario.map(() => structuredClone(q.horario[0]));
          });
          desenhar();
          msg.textContent = '';
          erroDosAlmocos([0, 1, 2, 3, 4, 5, 6]);
          document.getElementById(`jornada-mesmo-horario-${id}`)?.focus({ preventScroll: true });
          atualizarCiclo();
        }),
        marcar(`jornada-almoco-fixo-${id}`, 'Almoço em horário fixo', fixo, (liga) => {
          alterar((q) => {
            const da = (d) => q.horario[d];
            const daLoja = (d) => turnoDoHorario(ctx.dados.loja, d, { inicio: da(d).inicio, fim: da(d).fim }, ctx.config).intervalo ?? null;
            const cabe = (d) => (da(d).inicio < 720 && 780 < da(d).fim ? { inicio: 720, fim: 780 } : null);
            const lojas = TODOS.map(daLoja);
            // dia sem almoço da loja fica sem almoço; se nenhum dia tem, tenta 12:00-13:00 onde cabe
            const achado = lojas.some(Boolean) ? lojas : TODOS.map(cabe);
            q.horario.forEach((h, d) => { const a = liga ? achado[q.horarioPorDia ? d : 0] : null; h.almoco = a ? { ...a } : null; });
          });
          desenhar();
          msg.textContent = '';
          erroDosAlmocos(todos);
          document.getElementById(`jornada-almoco-fixo-${id}`)?.focus({ preventScroll: true });
          atualizarCiclo();
        }),
        ...(mesmo
          ? [el('div', { class: 'horas' }, hora(todos, 'inicio', `jornada-entrada-${id}`, 'Entra às'), hora(todos, 'fim', `jornada-saida-${id}`, 'Sai às')), ...almoco(todos, '')]
          : LONGOS.map((nome, d) => el('fieldset', { class: 'dia-horario' },
            el('legend', {}, nome),
            el('div', { class: 'horas' },
              hora([d], 'inicio', `jornada-entrada-${id}-${d}`, 'Entra às', `jornada-loja-${id}-${d}`),
              hora([d], 'fim', `jornada-saida-${id}-${d}`, 'Sai às', `jornada-loja-${id}-${d}`)),
            ...almoco([d], `-${d}`),
            el('p', { id: `jornada-loja-${id}-${d}`, class: 'ajuda' }, textoDoDiaDaLoja(ctx.dados.loja, d))))),
        msg);
      erroDosAlmocos(todos);
    }
    desenhar();
    return raiz;
  }

  // 12x36: a entrada do plantão e o intervalo; o plantão tem sempre a mesma duração.
  function blocoDoPlantao() {
    const { gradeMin, plantaoMin } = ctx.config.limites;
    const erro = el('p', { id: `jornada-plantao-entrada-${id}-erro`, class: 'erro', role: 'alert' });
    const plantao = el('p', { id: `jornada-plantao-${id}`, class: 'ajuda' });
    const desenharPlantao = () => {
      const { inicio, fim } = turnoDoPlantao(guardada(), ctx.config);
      plantao.textContent = `Plantão das ${hhmm(inicio)} às ${hhmm(fim)}, dia sim, dia não`;
    };
    desenharPlantao();
    const entrada = campoHora(`jornada-plantao-entrada-${id}`, 'Entrada do plantão', j.entrada, (input, terminou) => {
      const g = guardada();
      if (!g) return;
      const r = lerHora(input, g.entrada, terminou, ctx.config);
      if (!r) return;
      const { depoisDaMeiaNoite, minimo, maximo } = opcoesDoHorario(ctx.config);
      if (!depoisDaMeiaNoite && (r.valor < minimo || r.valor + plantaoMin > maximo)) {
        if (!terminou) return;
        input.value = hhmm(g.entrada);
        erro.textContent = ctx.config.textos.noturnoEmBreve;
        marcarErro(input, true, erro.id);
        return;
      }
      const nova = alterar((q) => { q.entrada = Math.min(r.valor, 1440 - gradeMin); });
      if (!nova) return;
      input.value = hhmm(nova.entrada);
      erro.textContent = r.mudou ? textoDoArredondamento(r.valor) : '';
      marcarErro(input, false, erro.id);
      atualizarCabecalho();
      desenharPlantao();
      desenharAvisos();
    }, 30, erro);
    return el('div', { class: 'plantao-12x36' }, entrada, plantao,
      marcar(`jornada-indenizado-${id}`, 'Intervalo indenizado (sem intervalo no plantão)', j.indenizado, (v) => { alterar((q) => { q.indenizado = v; }); }));
  }

  // Trocar de tipo recomeça a jornada com os valores do novo tipo; do 5x2 com ciclo ou horário para o 12x36, pergunta antes.
  const tipo = el('select', {
    id: `jornada-tipo-${id}`,
    change: async () => {
      const g = guardada();
      if (!g) return;
      if (tipo.value === '12x36' && (g.ciclo || g.horario)) {
        const ok = await confirmar({
          titulo: 'Trocar para 12x36?',
          texto: 'O ciclo de folgas e o horário fixo desta jornada se perdem. Não dá para desfazer.',
          acao: 'Trocar', destrutiva: true,
        });
        if (!ok) { tipo.value = g.tipo; return; }
      }
      abertas.add(id);
      ctx.mudar((d) => {
        mudarTipo(d, id, tipo.value, ctx.hoje(), ctx.config);
        d.equipeAlteradaEm = ctx.hoje().toISOString();
      });
    },
  }, el('option', { value: '5x2' }, '5x2'), el('option', { value: '12x36' }, '12x36'));
  tipo.value = j.tipo;

  const folgas = el('select', {
    id: `jornada-folgas-${id}`,
    change: async () => {
      if (folgas.value === 'gerador' && guardada().ciclo) {
        const ok = await confirmar({
          titulo: 'Voltar para "O gerador escolhe"?',
          texto: 'As folgas do ciclo e o horário fixo desta jornada serão apagados.',
          acao: 'Voltar', destrutiva: true,
        });
        if (!ok) { folgas.value = 'ciclo'; return; }
      }
      ctx.mudar((d) => {
        if (folgas.value === 'ciclo') comCiclo(d, id, ctx.hoje()); else semCiclo(d, id);
        d.equipeAlteradaEm = ctx.hoje().toISOString();
      });
    },
  }, el('option', { value: 'gerador' }, 'O gerador escolhe'), el('option', { value: 'ciclo' }, 'Ciclo fixo'));
  folgas.value = j.ciclo ? 'ciclo' : 'gerador';

  // Excluir
  const emUso = pessoasNaJornada(ctx.dados.equipe, id);
  const podeExcluir = podeExcluirJornada(ctx.dados.jornadas, ctx.dados.equipe, id);
  const ajudaExcluir = !podeExcluir && el('p', { id: `excluir-jornada-${id}-ajuda`, class: 'ajuda' },
    ctx.dados.jornadas.length <= 1 ? 'é a única jornada' : `em uso por ${quantas(emUso)}`);
  const excluir = el('button', {
    id: `excluir-jornada-${id}`, type: 'button', class: 'botao-secundario destrutivo', disabled: !podeExcluir,
    ...(ajudaExcluir && { 'aria-describedby': `excluir-jornada-${id}-ajuda` }),
    click: async () => {
      const g = guardada();
      const ok = await confirmar({
        titulo: 'Excluir esta jornada?',
        texto: `${g?.nome || 'Esta jornada'} deixa de existir. Não dá para desfazer.`,
        acao: 'Excluir', destrutiva: true,
      });
      if (!ok) return;
      if (!ctx.mudar((d) => {
        if (!excluirJornada(d, id)) return;
        d.equipeAlteradaEm = ctx.hoje().toISOString();
      })) return;
      abertas.delete(id);
      document.getElementById('incluir-jornada')?.focus();
    },
  }, icone('lixeira'), 'Excluir jornada');

  const duplicar = el('button', {
    id: `duplicar-jornada-${id}`, type: 'button', class: 'botao-secundario',
    click: () => {
      if (!podeIncluirJornada(ctx.dados.jornadas, ctx.config)) return;
      const copia = duplicarJornada(ctx.dados.jornadas, id);
      abertas.delete(id);
      abertas.add(copia.id);
      ctx.mudar((d) => {
        d.jornadas.push(copia);
        d.equipeAlteradaEm = ctx.hoje().toISOString();
      });
      document.getElementById(`jornada-nome-${copia.id}`)?.focus();
    },
  }, 'Duplicar jornada');

  // Tudo já é gravado ao editar; Salvar só fecha, anuncia e devolve o foco, ou aponta o campo inválido.
  const salvo = el('p', { class: 'ajuda', role: 'status' });
  const salvar = el('button', {
    id: `salvar-jornada-${id}`, type: 'button', class: 'botao-secundario',
    click: () => {
      const invalido = campos.querySelector('[aria-invalid="true"]');
      if (invalido) { invalido.focus(); return; }
      if (validarJornada(guardada(), ctx.config).some((e) => e.startsWith('almoco'))) {
        const g = guardada(), ruim = g.horarioPorDia ? g.horario.findIndex((h) => erroDoAlmocoFixo(h, ctx.config)) : -1;
        document.getElementById(`jornada-almoco-inicio-${id}${ruim < 0 ? '' : `-${ruim}`}`)?.focus();
        return;
      }
      alternar(false);
      salvo.textContent = 'Jornada salva';
      cabecalho.focus();
    },
  }, 'Salvar jornada');

  const campos = el('div', { id: `campos-jornada-${id}`, class: 'pessoa-campos', hidden: !aberta },
    campo(`jornada-nome-${id}`, 'Nome', nome, 'campo', erroDoNome),
    campo(`jornada-tipo-${id}`, 'Tipo', tipo),
    ...(j.tipo === '12x36' ? [blocoDoPlantao()] : [
      campo(`jornada-horas-${id}`, 'Horas por semana (no máximo)', horas, 'campo', erroDasHoras),
      campo(`jornada-folgas-${id}`, 'Folgas', folgas),
      j.ciclo && j.horario && el('p', { id: `jornada-horario-loja-${id}`, class: 'ajuda' }, textoDoHorarioDaLoja(ctx.dados.loja)),
      j.ciclo && blocoDoCiclo(),
      j.ciclo && j.horario && blocoDoHorario(),
      j.ciclo && efetiva,
    ]),
    avisos,
    el('div', { class: 'acoes' }, duplicar, excluir),
    ajudaExcluir,
    el('div', { class: 'acoes' }, salvar));

  atualizarCiclo();
  return el('li', { class: 'pessoa jornada' }, cabecalho, campos, salvo);
}

function inicioDoCiclo(ctx) {
  const erro = el('p', { id: 'inicio-do-ciclo-erro', class: 'erro', role: 'alert' });
  const entrada = el('input', {
    id: 'inicio-do-ciclo', type: 'date', value: ctx.dados.loja.inicioDoCiclo ?? '',
    change: () => {
      if (!ehSegunda(entrada.value)) {
        entrada.value = ctx.dados.loja.inicioDoCiclo ?? '';
        erro.textContent = 'escolha uma segunda-feira';
        marcarErro(entrada, true, erro.id);
        return;
      }
      if (!ctx.mudar((d) => { d.loja.inicioDoCiclo = entrada.value; d.equipeAlteradaEm = ctx.hoje().toISOString(); }, { redesenhar: false })) return;
      erro.textContent = '';
      marcarErro(entrada, false, erro.id);
    },
  });
  return campo('inicio-do-ciclo', 'Início do ciclo (segunda-feira)', entrada, 'campo',
    el('p', { class: 'ajuda' }, 'Nesta semana o rodízio A está na semana 1 do ciclo, o B na semana 2, e assim por diante. No 12x36, o rodízio A dá plantão nesta segunda e o B no dia seguinte. Mantenha a mesma data de um mês para o outro.'), erro);
}

export function montar(ctx) {
  const { jornadas } = ctx.dados;
  return [
    indicadorDePassos(ctx, '#/jornadas'),
    el('h1', {}, 'Jornadas'),
    el('p', {}, 'Cada jornada diz quantas horas por semana a pessoa pode trabalhar, no máximo. A escala pode dar menos para cobrir a loja, nunca mais. Se a convenção coletiva estiver marcada no passo Escala, o aviso da jornada diz quando o máximo muda.'),
    usaInicioDoCiclo(jornadas) && inicioDoCiclo(ctx),
    el('ul', { class: 'equipe' }, jornadas.map((j) => montarJornada(ctx, j))),
    podeIncluirJornada(jornadas, ctx.config) && el('button', {
      id: 'incluir-jornada', type: 'button', class: 'botao-secundario',
      click: () => ctx.mudar((d) => {
        d.jornadas.push(novaJornada(d.jornadas, ctx.config));
        d.equipeAlteradaEm = ctx.hoje().toISOString();
      }),
    }, 'Incluir jornada'),
    el('div', { class: 'acoes' },
      el('button', { id: 'continuar', type: 'button', class: 'botao-primario', click: () => ctx.ir('#/equipe') }, 'Continuar para a equipe')),
    voltarAoInicio(ctx),
  ].filter(Boolean);
}
