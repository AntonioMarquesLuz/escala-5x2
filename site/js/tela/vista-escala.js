// A vista da escala: uma só para a simulação e para o modo completo. Desenha o modelo de `montarSemana`.
// Não guarda estado: trocar de semana ou de dia grava em ctx.tela e pede o redesenho.
import { montarSemana, ROTULOS } from '../motor/apresentacao.js';
import { formatarMinutos } from '../motor/tempo.js';
import { el, icone } from './dom.js';
import { corpoDoAchado, textoDaFalta, textoDaFaltaDoDia } from './mensagens.js';

const juntar = (lista) => (lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}`);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const diaPorExtenso = (d) => `${d.longo}, ${d.data}`;

// "Feriado nesta semana: Sexta, 25/12"; o aviso entre parênteses só vai quando `nota` vem (a conferência já o diz no modo completo)
export const fraseDosFeriados = (dias, nota) =>
  `${dias.length === 1 ? 'Feriado' : 'Feriados'} nesta semana: ${juntar(dias.map(diaPorExtenso))}${nota ? ` (${nota})` : ''}`;

// Erros da semana da tela, por dia (0 a 6) e por pessoa e dia. Achado sem dia (regra da semana) não marca nada: só aparece na lista.
export function marcasDeErro(achados, semana) {
  const dias = new Array(7).fill(0), celulas = new Map();
  for (const a of achados) {
    if (a.nivel !== 'erro' || a.dia === null || Math.floor(a.dia / 7) !== semana) continue;
    const chave = `${a.pessoaId}-${a.dia % 7}`;
    dias[a.dia % 7]++;
    celulas.set(chave, [...(celulas.get(chave) ?? []), a]);
  }
  return { dias, celulas };
}
const errosDaCelula = (marcas, pessoaId, dia) => marcas.celulas.get(`${pessoaId}-${dia % 7}`) ?? [];
const marcaDeErro = () => el('span', { class: 'marca-erro' }, icone('erro'));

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

function abas(ctx, m, abertos, atual, marcas) {
  const proximo = (de, passo) => { if (!abertos.some(Boolean)) return de; let i = de; do i = (i + passo + 7) % 7; while (!abertos[i]); return i; };
  // o redesenho recria a barra no começo; quando ela rola de lado (texto grande), a aba escolhida é trazida para a vista
  const escolher = (i) => {
    ctx.tela.dia = i; ctx.redesenhar();
    const aba = document.getElementById(`aba-${i}`);
    aba?.focus({ preventScroll: true });
    aba?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  return el('div', { class: 'abas', role: 'tablist', 'aria-label': 'Dias da semana' }, m.dias.map((d, i) => {
    const erros = marcas.dias[i];
    const notas = [erros > 0 && plural(erros, 'erro', 'erros'), d.feriado && 'feriado', !abertos[i] && 'sem expediente'].filter(Boolean);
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
    }, d.curto, erros > 0 && marcaDeErro());
  }));
}

// O que a pessoa faz no dia, em palavras: o nome acessível do toque, no cartão e na tabela.
// `motivos`: o porquê de cada erro; a tabela os leva no nome (o cartão os mostra em texto, abaixo da linha).
export const nomeDoToque = (l, d, erros = 0, motivos = [], horas = '') => {
  const oQueMostra = l.tipo === 'trabalho' && l.horario ? `${l.horario}${l.almoco ? `, ${l.almoco}` : ''}${horas ? `, ${horas}` : ''}` : ROTULOS[l.tipo] ?? 'Trabalho';
  const quem = l.funcao ? `${l.nome}, ${l.funcao}` : l.nome;
  return `${quem}, ${d.longo} ${d.data}: ${oQueMostra}${l.conta ? `, ${l.conta}` : ''}${erros > 0 ? `, ${plural(erros, 'erro', 'erros')}${motivos.length ? `: ${motivos.join('. ')}` : ''}` : ''}`;
};

// O nome que abre a janela da pessoa (só no passo Escala); `id` separa o botão do cartão do da tabela.
const nomeDaPessoa = (pessoaId, nome, aoTocarNoNome, id) => (aoTocarNoNome
  ? el('button', { id, type: 'button', class: 'nome-pessoa', 'aria-label': `Editar ${nome}`, click: () => aoTocarNoNome(pessoaId) }, nome)
  : nome);

function linhaDoCartao(l, d, aoTocarNoDia, erros, aoTocarNoNome) {
  const dia = d.dia;
  const nome = el('span', { class: 'nome' }, nomeDaPessoa(l.pessoaId, l.nome, aoTocarNoNome, `nome-cartao-${l.pessoaId}`));
  const conteudo = [l.funcao && el('span', { class: 'funcao' }, l.funcao)];
  if (l.tipo === 'trabalho') {
    if (l.horario) {
      const [entrada, saida] = l.horario.split('–');
      const bloco = (rotulo, hora) => el('span', {}, el('small', {}, rotulo), hora);
      conteudo.push(el('span', { class: 'horarios' },
        bloco('Entrada', entrada), l.almoco && bloco('Almoço', l.almoco.replace(/^almoço /, '')), bloco('Saída', saida)));
      if (l.conta) conteudo.push(el('span', { class: 'conta' }, l.conta));
    }
  } else conteudo.push(el('span', { class: `etiqueta ${l.tipo}` }, ROTULOS[l.tipo]));
  if (!aoTocarNoDia) return el('div', { class: 'linha' }, nome, ...conteudo);
  // O nome-botão fica ao lado do botão do dia, nunca dentro dele (botão dentro de botão é inválido e os dois toques disparariam).
  const botao = (classe, filhos) => el('button', {
    id: `toque-${l.pessoaId}-${dia}`, type: 'button', class: classe, 'aria-label': nomeDoToque(l, d, erros), 'aria-describedby': 'ajuste-dica',
    click: () => aoTocarNoDia(l.pessoaId, dia),
  }, ...filhos);
  return aoTocarNoNome ? el('div', { class: 'linha' }, nome, botao('toque', conteudo)) : botao('linha', [nome, ...conteudo]);
}

// A falta do dia numa linha, com a lista por horário atrás do "Ver por horário" (<details> abre por toque e por teclado)
const faltasEmUmaLinha = (faltas, prefixo = '') => el('details', { class: 'faltas' },
  el('summary', {}, icone('aviso'),
    el('span', {}, `${prefixo}${textoDaFaltaDoDia(faltas)}`, ' ', el('span', { class: 'ver-horario' }, 'Ver por horário'))),
  el('ul', {}, faltas.map((f) => el('li', {}, icone('aviso'), textoDaFalta(f)))));

function cartaoDoDia(d, i, aoTocarNoDia, marcas, config, faltaNumaLinha, aoTocarNoNome) {
  return el('section', { class: marcas.dias[i] > 0 ? 'cartao-dia com-erro' : 'cartao-dia', role: 'tabpanel', id: 'painel-dia', 'aria-labelledby': `aba-${i}` },
    el('h3', {}, diaPorExtenso(d), d.feriado && ' · feriado'),
    el('p', { class: 'resumo' }, `${d.trabalhando} de ${d.linhas.length} ${d.trabalhando === 1 ? 'trabalha' : 'trabalham'}`),
    el('ul', {}, d.linhas.map((l) => {
      const achados = errosDaCelula(marcas, l.pessoaId, d.dia);
      return el('li', { class: achados.length > 0 ? 'com-erro' : false },
        linhaDoCartao(l, d, aoTocarNoDia, achados.length, aoTocarNoNome),
        achados.map((a) => el('p', { class: 'motivo-erro' }, icone('erro'), corpoDoAchado(a, config))));
    })),
    d.faltas.length > 0 && (faltaNumaLinha ? faltasEmUmaLinha(d.faltas)
      : el('ul', { class: 'faltas' }, d.faltas.map((f) => el('li', {}, icone('aviso'), textoDaFalta(f))))));
}

function vistaCelular(ctx, m, entradas, aoTocarNoDia, marcas, faltaNumaLinha, aoTocarNoNome) {
  const abertos = entradas.loja.dias.map((d) => d.aberto);
  const atual = abertos[ctx.tela.dia] ? ctx.tela.dia : Math.max(0, abertos.indexOf(true));
  return el('div', { class: 'vista-celular' },
    abas(ctx, m, abertos, atual, marcas),
    cartaoDoDia(m.dias[atual], atual, aoTocarNoDia, marcas, ctx.config, faltaNumaLinha, aoTocarNoNome));
}

function celulaDaPessoa(l, d, aoTocarNoDia, achados, config) {
  const erros = achados.length;
  const trabalha = l.tipo === 'trabalho' && l.horario;
  const comBotao = aoTocarNoDia && d.aberto;
  // Só a célula com botão encolhe para "8h" (o horário vai no nome e no title do botão); sem botão, o horário fica à vista, como na impressão.
  const conteudo = trabalha
    ? (comBotao ? [el('span', {}, l.horas)] : [el('span', {}, l.horario), l.almoco && el('small', {}, l.almoco)])
    : l.tipo === 'trabalho' ? [] : [el('span', { class: `etiqueta ${l.tipo}` }, ROTULOS[l.tipo])];
  const classe = [l.tipo === 'trabalho' && 'trabalho', !d.aberto && 'sem-expediente', erros > 0 && 'com-erro'].filter(Boolean).join(' ');
  if (erros > 0) conteudo.unshift(marcaDeErro());
  const title = trabalha ? `${l.horario}${l.almoco ? ` · ${l.almoco}` : ''}` : false;
  if (!comBotao) return el('td', { class: classe || false }, ...conteudo);
  return el('td', { class: classe || false }, el('button', {
    id: `celula-${l.pessoaId}-${d.dia}`, type: 'button', class: 'celula', title,
    'aria-label': nomeDoToque(l, d, erros, achados.map((a) => corpoDoAchado(a, config)), trabalha ? `${l.horas} de trabalho` : ''), 'aria-describedby': 'ajuste-dica', click: () => aoTocarNoDia(l.pessoaId, d.dia),
  }, ...conteudo));
}

function vistaComputador(m, aoTocarNoDia, marcas, config, faltaNumaLinha, aoTocarNoNome) {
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
        el('th', { scope: 'row' }, nomeDaPessoa(p.pessoaId, p.nome, aoTocarNoNome, `nome-${p.pessoaId}`), m.dias[0].linhas[n].funcao && el('small', {}, m.dias[0].linhas[n].funcao)),
        m.dias.map((d) => celulaDaPessoa(d.linhas[n], d, aoTocarNoDia, errosDaCelula(marcas, p.pessoaId, d.dia), config)),
        el('td', { class: 'trabalho' }, p.trabalho, el('small', {}, plural(p.folgas, 'folga', 'folgas'))))),
      total('Trabalhando', (d) => el('td', {}, String(d.trabalhando))),
      total('Abre', (d) => nomes(d.abre)),
      total('Fecha', (d) => nomes(d.fecha))));
  const faltas = m.dias.flatMap((d) => d.faltas.map((f) => ({ d, f })));
  return el('div', { class: 'vista-computador' },
    el('div', { class: 'regiao-tabela', role: 'region', 'aria-label': 'Escala da semana', tabindex: 0 }, tabela),
    faltaNumaLinha ? m.dias.filter((d) => d.faltas.length > 0).map((d) => faltasEmUmaLinha(d.faltas, `${diaPorExtenso(d)}: `))
      : faltas.length > 0 && el('ul', { class: 'faltas' }, faltas.map(({ d, f }) => el('li', {}, icone('aviso'), `${diaPorExtenso(d)}: ${textoDaFalta(f)}`))));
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

// `achados`: o que a conferência achou; a simulação não passa nenhum. `notaDoFeriado`: junta o aviso da convenção à frase do feriado.
// `faltaNumaLinha`: a falta de cada dia vira uma linha, com a lista por horário atrás de um botão.
// `aoTocarNoNome(pessoaId)`: o nome da pessoa vira botão (a simulação não passa).
export function montarVista(ctx, entradas, turnos, { aoTocarNoDia, aoTocarNoNome, achados = [], notaDoFeriado = false, faltaNumaLinha = false } = {}) {
  const semana = ctx.tela.semana;
  const marcas = marcasDeErro(achados, semana);
  const m = { ...montarSemana(entradas, turnos, semana, ctx.config), numero: semana + 1 };
  m.dias.forEach((d, i) => { d.aberto = entradas.loja.dias[i].aberto; });
  const feriados = m.dias.filter((d) => d.feriado);
  return [
    barraDaSemana(ctx, semana, m.periodo),
    // acima das duas vistas: na tabela (64rem ou mais) a vista do celular não aparece
    feriados.length > 0 && el('p', { class: 'feriados-da-semana' }, fraseDosFeriados(feriados, notaDoFeriado && ctx.config.textos.feriado)),
    vistaCelular(ctx, m, entradas, aoTocarNoDia, marcas, faltaNumaLinha, aoTocarNoNome),
    vistaComputador(m, aoTocarNoDia, marcas, ctx.config, faltaNumaLinha, aoTocarNoNome),
    ...resumos(ctx, m),
  ].filter(Boolean);
}
