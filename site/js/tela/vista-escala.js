// A vista da escala: uma só para a simulação e para o modo completo. Desenha o modelo de `montarSemana`.
// Não guarda estado: trocar de semana ou de dia grava em ctx.tela e pede o redesenho.
import { montarSemana, ROTULOS } from '../motor/apresentacao.js';
import { formatarMinutos } from '../motor/tempo.js';
import { el, icone } from './dom.js';
import { textoDaFalta } from './mensagens.js';

const juntar = (lista) => (lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}`);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const diaPorExtenso = (d) => `${d.longo}, ${d.data}`;

function barraDaSemana(ctx, semana, periodo) {
  const ultima = ctx.config.limites.semanas - 1;
  const ir = (nova, usado, outro) => {
    ctx.tela.semana = nova;
    ctx.redesenhar();
    // a seta usada pode ter acabado de ficar desabilitada: o foco vai para a outra
    if (document.getElementById(usado)?.disabled) document.getElementById(outro)?.focus({ preventScroll: true });
  };
  const seta = (id, rotulo, texto, desabilitada, aoTocar) =>
    el('button', { id, type: 'button', class: 'botao-secundario seta', 'aria-label': rotulo, disabled: desabilitada, click: aoTocar }, texto);
  return el('div', { class: 'semana-barra' },
    el('h2', { id: 'semana-titulo' }, `Semana ${semana + 1} · ${periodo.inicio} a ${periodo.fim}`),
    seta('semana-anterior', 'Semana anterior', '‹', semana === 0, () => ir(semana - 1, 'semana-anterior', 'semana-seguinte')),
    seta('semana-seguinte', 'Próxima semana', '›', semana === ultima, () => ir(semana + 1, 'semana-seguinte', 'semana-anterior')));
}

function abas(ctx, m, abertos, atual) {
  const proximo = (de, passo) => { if (!abertos.some(Boolean)) return de; let i = de; do i = (i + passo + 7) % 7; while (!abertos[i]); return i; };
  // o redesenho recria a barra no começo; quando ela rola de lado (texto grande), a aba escolhida é trazida para a vista
  const escolher = (i) => {
    ctx.tela.dia = i; ctx.redesenhar();
    const aba = document.getElementById(`aba-${i}`);
    aba?.focus({ preventScroll: true });
    aba?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  return el('div', { class: 'abas', role: 'tablist', 'aria-label': 'Dias da semana' }, m.dias.map((d, i) => {
    const notas = [d.feriado && 'feriado', !abertos[i] && 'sem expediente'].filter(Boolean);
    return el('button', {
      id: `aba-${i}`, type: 'button', role: 'tab', 'aria-controls': 'painel-dia',
      'aria-selected': String(i === atual), tabindex: i === atual ? 0 : -1,
      'aria-disabled': abertos[i] ? false : 'true',
      'aria-label': notas.length ? [d.curto, ...notas].join(', ') : false,
      click: () => { if (abertos[i]) escolher(i); },
      keydown: (e) => {
        const passo = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!passo) return;
        e.preventDefault();
        escolher(proximo(i, passo));
      },
    }, d.curto);
  }));
}

// O que a pessoa faz no dia, em palavras: o nome acessível do toque, no cartão e na tabela
const nomeDoToque = (l, d) => {
  const oQueMostra = l.tipo === 'trabalho' && l.horario ? `${l.horario}${l.almoco ? `, ${l.almoco}` : ''}` : ROTULOS[l.tipo] ?? 'Trabalho';
  return `${l.nome}, ${d.longo} ${d.data}: ${oQueMostra}`;
};

function linhaDoCartao(l, d, aoTocarNoDia) {
  const dia = d.dia;
  const conteudo = [el('span', { class: 'nome' }, l.nome), l.funcao && el('span', { class: 'funcao' }, l.funcao)];
  if (l.tipo === 'trabalho') {
    if (l.horario) {
      const [entrada, saida] = l.horario.split('–');
      const bloco = (rotulo, hora) => el('span', {}, el('small', {}, rotulo), hora);
      conteudo.push(el('span', { class: 'horarios' },
        bloco('Entrada', entrada), l.almoco && bloco('Almoço', l.almoco.replace(/^almoço /, '')), bloco('Saída', saida)));
      if (l.conta) conteudo.push(el('span', { class: 'conta' }, l.conta));
    }
  } else conteudo.push(el('span', { class: `etiqueta ${l.tipo}` }, ROTULOS[l.tipo]));
  return aoTocarNoDia
    ? el('button', { id: `toque-${l.pessoaId}-${dia}`, type: 'button', class: 'linha', 'aria-label': nomeDoToque(l, d), click: () => aoTocarNoDia(l.pessoaId, dia) }, ...conteudo)
    : el('div', { class: 'linha' }, ...conteudo);
}

function cartaoDoDia(d, i, aoTocarNoDia) {
  return el('section', { class: 'cartao-dia', role: 'tabpanel', id: 'painel-dia', 'aria-labelledby': `aba-${i}` },
    el('h3', {}, diaPorExtenso(d), d.feriado && ' · feriado'),
    el('p', { class: 'resumo' }, `${d.trabalhando} de ${d.linhas.length} ${d.trabalhando === 1 ? 'trabalha' : 'trabalham'}`),
    el('ul', {}, d.linhas.map((l) => el('li', {}, linhaDoCartao(l, d, aoTocarNoDia)))),
    d.faltas.length > 0 && el('ul', { class: 'faltas' }, d.faltas.map((f) => el('li', {}, icone('aviso'), textoDaFalta(f)))));
}

function vistaCelular(ctx, m, entradas, aoTocarNoDia) {
  const abertos = entradas.loja.dias.map((d) => d.aberto);
  const atual = abertos[ctx.tela.dia] ? ctx.tela.dia : Math.max(0, abertos.indexOf(true));
  const feriados = m.dias.filter((d) => d.feriado).map(diaPorExtenso);
  return el('div', { class: 'vista-celular' },
    feriados.length > 0 && el('p', { class: 'feriados-da-semana' }, `${feriados.length === 1 ? 'Feriado' : 'Feriados'} nesta semana: ${juntar(feriados)} (${ctx.config.textos.feriado})`),
    abas(ctx, m, abertos, atual),
    cartaoDoDia(m.dias[atual], atual, aoTocarNoDia));
}

function celulaDaPessoa(l, d, aoTocarNoDia) {
  const trabalha = l.tipo === 'trabalho' && l.horario;
  const conteudo = trabalha
    ? [el('span', {}, l.horario), l.almoco && el('small', {}, l.almoco)]
    : l.tipo === 'trabalho' ? [] : [el('span', { class: `etiqueta ${l.tipo}` }, ROTULOS[l.tipo])];
  const classe = [l.tipo === 'trabalho' && 'trabalho', !d.aberto && 'sem-expediente'].filter(Boolean).join(' ');
  if (!aoTocarNoDia || !d.aberto) return el('td', { class: classe || false }, ...conteudo);
  return el('td', { class: classe || false }, el('button', {
    id: `celula-${l.pessoaId}-${d.dia}`, type: 'button', class: 'celula',
    'aria-label': nomeDoToque(l, d), click: () => aoTocarNoDia(l.pessoaId, d.dia),
  }, ...conteudo));
}

function vistaComputador(m, aoTocarNoDia) {
  const total = (rotulo, valor) => el('tr', { class: 'total' }, el('th', { scope: 'row' }, rotulo), m.dias.map(valor), el('td'));
  const nomes = (lista) => el('td', {}, lista.length ? lista.join(', ') : '—');
  const tabela = el('table', { class: 'tabela-semanal' },
    el('caption', {}, `Semana ${m.numero} · ${m.periodo.inicioCompleto} a ${m.periodo.fimCompleto}`),
    el('thead', {}, el('tr', {},
      el('th', { scope: 'col' }, 'Pessoa'),
      m.dias.map((d) => el('th', { scope: 'col' }, `${d.curto} ${d.data}`, d.feriado && el('small', {}, 'feriado'), !d.aberto && el('small', {}, 'sem expediente'))),
      el('th', { scope: 'col' }, 'Na semana'))),
    el('tbody', {},
      m.pessoas.map((p, n) => el('tr', {},
        el('th', { scope: 'row' }, p.nome, m.dias[0].linhas[n].funcao && el('small', {}, m.dias[0].linhas[n].funcao)),
        m.dias.map((d) => celulaDaPessoa(d.linhas[n], d, aoTocarNoDia)),
        el('td', { class: 'trabalho' }, p.trabalho, el('small', {}, plural(p.folgas, 'folga', 'folgas'))))),
      total('Trabalhando', (d) => el('td', {}, String(d.trabalhando))),
      total('Abre', (d) => nomes(d.abre)),
      total('Fecha', (d) => nomes(d.fecha))));
  const faltas = m.dias.flatMap((d) => d.faltas.map((f) => ({ d, f })));
  return el('div', { class: 'vista-computador' },
    el('div', { class: 'regiao-tabela', role: 'region', 'aria-label': 'Escala da semana', tabindex: 0 }, tabela),
    faltas.length > 0 && el('ul', { class: 'faltas' }, faltas.map(({ d, f }) => el('li', {}, icone('aviso'), `${diaPorExtenso(d)}: ${textoDaFalta(f)}`))));
}

function resumos(ctx, m) {
  const { pedidoMin, cobertoMin, faltaMin, frase } = m.resumo;
  const par = (rotulo, min) => el('div', {}, el('dt', {}, rotulo), el('dd', {}, formatarMinutos(min)));
  return [
    el('section', { class: 'resumo-semana' },
      el('h3', {}, 'Resumo da semana'),
      el('dl', {}, par('Horas que a loja pede', pedidoMin), par('Horas cobertas', cobertoMin), par('Horas descobertas', faltaMin)),
      el('p', {}, frase)),
    el('section', { class: 'resumo-pessoas' },
      el('h3', {}, 'Resumo por pessoa'),
      el('ul', {}, m.pessoas.map((p) => el('li', {},
        el('strong', {}, p.nome),
        `: ${p.trabalho} na semana, ${plural(p.folgas, 'folga', 'folgas')}, ${plural(p.domingosDeFolga, 'domingo de folga', 'domingos de folga')} nas ${ctx.config.limites.semanas} semanas`,
        p.linhaNoturna && el('small', { class: 'noturna' }, p.linhaNoturna))))),
  ];
}

export function montarVista(ctx, entradas, turnos, { aoTocarNoDia } = {}) {
  const semana = ctx.tela.semana;
  const m = { ...montarSemana(entradas, turnos, semana, ctx.config), numero: semana + 1 };
  m.dias.forEach((d, i) => { d.aberto = entradas.loja.dias[i].aberto; });
  return [
    barraDaSemana(ctx, semana, m.periodo),
    vistaCelular(ctx, m, entradas, aoTocarNoDia),
    vistaComputador(m, aoTocarNoDia),
    ...resumos(ctx, m),
  ];
}
