// Passo 2 do modo completo: as jornadas. Cada mudança é gravada na hora; só o toque num botão mexe no desenho da tela.
import { avisosDaJornada, duplicarJornada, excluirJornada, lerHoras, novaJornada, pessoasNaJornada, podeExcluirJornada, podeIncluirJornada, regrasDaJornada, validarJornada } from '../dados/jornadas.js';
import { confirmar, el, icone, indicadorDePassos, voltarAoInicio } from './dom.js';
import { campo, marcarErro } from './horario.js';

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
    detalhe.textContent = `${g.tipo} · ${virgula(g.semanalH)}h por semana · ${quantas(pessoasNaJornada(ctx.dados.equipe, id))}`;
  };
  atualizarCabecalho();

  const aberta = abertas.has(id) || j.nome === '';
  const acao = el('span', { class: 'acao' }, aberta ? 'Fechar' : 'Editar');
  const cabecalho = el('button', {
    id: `cabecalho-jornada-${id}`, type: 'button', class: 'pessoa-cabecalho', 'aria-controls': `campos-jornada-${id}`, 'aria-expanded': aberta ? 'true' : 'false',
    click: () => {
      const abrir = cabecalho.getAttribute('aria-expanded') !== 'true';
      cabecalho.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      campos.hidden = !abrir;
      acao.textContent = abrir ? 'Fechar' : 'Editar';
      if (abrir) abertas.add(id); else abertas.delete(id);
    },
  }, el('span', { class: 'pessoa-texto' }, nomeNoCabecalho, detalhe), acao);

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
        avisosDaJornada(g, ctx.dados.opcoes, ctx.config).map((a) => el('li', { class: 'aviso-destaque' }, a)),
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

  // Excluir
  const emUso = pessoasNaJornada(ctx.dados.equipe, id);
  const podeExcluir = podeExcluirJornada(ctx.dados.jornadas, ctx.dados.equipe, id);
  const ajudaExcluir = !podeExcluir && el('p', { class: 'ajuda' },
    ctx.dados.jornadas.length <= 1 ? 'é a única jornada' : `em uso por ${quantas(emUso)}`);
  const excluir = el('button', {
    id: `excluir-jornada-${id}`, type: 'button', class: 'botao-secundario destrutivo', disabled: !podeExcluir,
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
      ctx.mudar((d) => {
        d.jornadas.push(duplicarJornada(d.jornadas, id));
        d.equipeAlteradaEm = ctx.hoje().toISOString();
      });
    },
  }, 'Duplicar jornada');

  const campos = el('div', { id: `campos-jornada-${id}`, class: 'pessoa-campos', hidden: !aberta },
    campo(`jornada-nome-${id}`, 'Nome', nome, 'campo', erroDoNome),
    el('p', { class: 'ajuda' }, `Tipo: ${j.tipo}`),
    campo(`jornada-horas-${id}`, 'Horas por semana (no máximo)', horas, 'campo', erroDasHoras),
    avisos,
    duplicar,
    excluir,
    ajudaExcluir);

  return el('li', { class: 'pessoa jornada' }, cabecalho, campos);
}

export function montar(ctx) {
  const { jornadas } = ctx.dados;
  return [
    indicadorDePassos(ctx, '#/jornadas'),
    el('h1', {}, 'Jornadas'),
    el('p', {}, 'Cada jornada diz quantas horas por semana a pessoa pode trabalhar, no máximo. A escala pode dar menos para cobrir a loja, nunca mais. Se a convenção coletiva estiver marcada no passo Escala, o aviso da jornada diz quando o máximo muda.'),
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
