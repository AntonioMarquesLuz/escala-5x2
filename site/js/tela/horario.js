// O controle de dias e horários da loja (usado em Simular rápido e, depois, no passo Loja).
// Cuida de si mesmo: guarda a própria cópia dos dias e avisa quem o usa por `aoMudar`.
// Mudança de estrutura redesenha o conteúdo; mudança de valor só atualiza os campos no lugar.
import { almocosIguais, dadosVazios } from '../dados/formato.js';
import { aplicarAtalho, arredondarNaGrade, erroDoAlmoco, opcoesDoHorario, validarLoja } from '../dados/loja.js';
import { LONGOS } from '../motor/calendario.js';
import { hhmm, paraMinutos } from '../motor/tempo.js';
import { confirmar, el } from './dom.js';
import { textoDoArredondamento, textoDoErro } from './mensagens.js';

export const campo = (id, rotulo, input, classe = 'campo', ...extra) => el('div', { class: classe }, el('label', { for: id }, rotulo), input, ...extra);
// Num campo de hora o Chrome manda "change" a cada tecla: enquanto a pessoa digita (`terminou` falso) nada é escrito no campo.
// `grade`: os minutos entre as horas que o campo oferece.
export const campoHora = (id, rotulo, minutos, aoMudar, grade = 30, ...extra) => {
  let digitou = false;
  const fim = (terminou) => { aoMudar(input, terminou); };
  const input = el('input', {
    id, type: 'time', step: String(grade * 60), value: hhmm(minutos),
    keydown: (e) => { if (e.key === 'Enter') { fim(true); digitou = false; } else digitou = true; },
    change: () => fim(!digitou),
    blur: () => { fim(true); digitou = false; },
  });
  return campo(id, rotulo, input, 'campo campo-hora', ...extra);
};

const escrever = (input, minutos) => { if (input.value !== hhmm(minutos)) input.value = hhmm(minutos); };

/** A hora do campo, arredondada, ou null quando ainda não há nada a fazer. `antigo` é a hora dos dados, em minutos. */
export function lerHora(input, antigo, terminou, config, grade) {
  if (input.value === hhmm(antigo)) return null;
  if (input.value === '') { if (terminou) input.value = hhmm(antigo); return null; }
  const r = arredondarNaGrade(paraMinutos(input.value), config, grade);
  return r.mudou && !terminou ? null : r;
}
export const marcar = (id, texto, marcado, aoMudar) => {
  const input = el('input', { id, type: 'checkbox', checked: marcado, change: () => aoMudar(input.checked) });
  return el('label', { class: 'marcar' }, input, el('span', {}, texto));
};
// `data-ajuda`: o id de um texto de apoio fixo do campo; ele continua no aria-describedby com o erro e sem ele.
export const marcarErro = (input, ruim, idMsg) => {
  if (!input) return;
  const ids = [ruim && idMsg, input.getAttribute('data-ajuda')].filter(Boolean).join(' ');
  if (ruim) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  if (ids) input.setAttribute('aria-describedby', ids); else input.removeAttribute('aria-describedby');
};

/** Número inteiro de 1 a `max` escrito num campo, ou null. */
export function lerInteiro(texto, max = Infinity) {
  const n = texto.trim() === '' ? NaN : Number(texto);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}
export const textoDoNumero = (max) => `informe um número inteiro de 1 a ${max}`;
export function campoNumero({ id, rotulo, valor, max, aoMudar }, ...extra) {
  const input = el('input', { id, type: 'number', inputmode: 'numeric', min: 1, max, step: 1, value: valor, change: () => aoMudar(input) });
  return campo(id, rotulo, input, 'campo', ...extra);
}

const REVEZAMENTOS = [[60, '1 hora'], [90, '1 hora e 30 minutos'], [120, '2 horas']];

/** Terça a sexta têm algo (horas, picos ou, com `almocos`, o almoço) que a cópia da segunda apagaria? */
export const diasDiferemDaSegunda = (dias, almocos = null) => [dias, almocos].some((lista) => lista
  && lista.slice(1, 5).some((d) => JSON.stringify(d) !== JSON.stringify(lista[0])));

/** Tocar no tipo de negócio `id` apagaria horas ajustadas à mão? Só a semana (aberto, abre, fecha) conta; dia fechado não mostra horas. */
export function atalhoApagaAjuste(loja, id, config) {
  const semana = (l) => JSON.stringify(l.dias.map((d) => (d.aberto ? [d.abre, d.fecha] : null)));
  const atual = semana(loja);
  const base = { dias: dadosVazios().loja.dias, horarioPorDia: false };
  const feita = !(atual === semana(base) || config.atalhos.some((a) => atual === semana(aplicarAtalho(base, a.id, config))));
  return feita && atual !== semana(aplicarAtalho(loja, id, config));
}

export function montarHorario({ dias: diasRecebidos, horarioPorDia: porDiaRecebido, comPicos, comPessoasPorDia, config, aoMudar, antesDosDias = null, almocos: almocosRecebidos = null }) {
  let dias = structuredClone(diasRecebidos), horarioPorDia = porDiaRecebido;
  const almocos = almocosRecebidos && structuredClone(almocosRecebidos);
  const raiz = el('div', { class: 'horario' });
  const { depoisDaMeiaNoite, minimo, maximo, aberta24h } = opcoesDoHorario(config);
  const { gradeMin, equipeMax } = config.limites;
  let atualizadores = [];

  const avisar = () => aoMudar(structuredClone(dias), horarioPorDia, almocos && structuredClone(almocos));
  const linhas = () => (horarioPorDia
    ? LONGOS.map((nome, i) => ({ k: i, dias: [i], nome }))
    : [{ k: 0, dias: [0, 1, 2, 3, 4], nome: 'Segunda a sexta' }, { k: 5, dias: [5], nome: 'Sábado' }, { k: 6, dias: [6], nome: 'Domingo' }]);
  const noCampo = (id) => raiz.querySelector(`[id="${id}"]`);

  function estrutura(fazer, foco, reserva) {
    fazer();
    desenhar();
    (noCampo(foco) ?? noCampo(reserva ?? ''))?.focus({ preventScroll: true });
    avisar();
  }
  function valor(fazer) { // mudança de valor: nada é redesenhado
    fazer();
    atualizar();
    avisar();
  }

  function atualizar() { atualizadores.forEach((f) => f()); }

  // Erros dos dados, linha por linha
  function mostrarErros(l) {
    const erros = validarLoja({ dias, almocoPorDia: false, almocos: almocosIguais(null, 60) }, config).filter((e) => l.dias.includes(e.dia));
    const tem = (codigo) => erros.some((e) => e.erro === codigo);
    const msg = noCampo(`msg-${l.k}`);
    msg.textContent = [...new Set(erros.map((e) => textoDoErro(e.erro, config)))].join('; ');
    const doDia = l.dias.map((i) => dias[i]);
    const idMsg = `msg-${l.k}`;
    marcarErro(noCampo(`abre-${l.k}`), tem('noturno-em-breve') && doDia.some((d) => d.abre < minimo), idMsg);
    marcarErro(noCampo(`fecha-${l.k}`),
      tem('fecha-antes-de-abrir') || tem('invade-o-dia-seguinte') || (tem('noturno-em-breve') && doDia.some((d) => d.fecha > maximo)), idMsg);
    dias[l.k].picos.forEach((_, j) => {
      for (const parte of ['inicio', 'fim']) marcarErro(noCampo(`pico-${l.k}-${j}-${parte}`), tem('pico-fora-do-horario'), idMsg);
    });
  }

  function recusar(l, texto) { noCampo(`msg-${l.k}`).textContent = texto; }
  const nota = (l, arredondado) => { noCampo(`nota-${l.k}`).textContent = arredondado.mudou ? textoDoArredondamento(arredondado.valor) : ''; };

  // Hora de abre ou fecha, digitada
  function mudarHora(l, campoDoDia, input, terminou) {
    const antigo = dias[l.k][campoDoDia];
    const r = lerHora(input, antigo, terminou, config);
    if (!r) return;
    if (campoDoDia === 'abre' && r.valor === 1440) r.valor = 1440 - gradeMin;
    if (!depoisDaMeiaNoite && (r.valor < minimo || r.valor > maximo)) {
      if (!terminou) return;
      escrever(input, antigo);
      recusar(l, config.textos.noturnoEmBreve);
      return;
    }
    valor(() => {
      for (const i of l.dias) {
        dias[i][campoDoDia] = r.valor;
        if (depoisDaMeiaNoite) { const f = dias[i].fecha % 1440; dias[i].fecha = f <= dias[i].abre ? f + 1440 : f; }
      }
      escrever(input, dias[l.k][campoDoDia]);
      nota(l, r);
    });
  }

  function mudarPessoas(l, input, nomeNoDia, j) {
    const n = lerInteiro(input.value, equipeMax);
    const atual = j === undefined ? dias[l.k][nomeNoDia] : dias[l.k].picos[j].pessoas;
    if (n === null) { input.value = atual; recusar(l, textoDoNumero(equipeMax)); return; }
    valor(() => {
      for (const i of l.dias) { if (j === undefined) dias[i][nomeNoDia] = n; else dias[i].picos[j].pessoas = n; }
    });
  }

  // Hora de um pico: arredonda com a nota; com o noturno ligado, hora antes da abertura é do dia seguinte
  function mudarHoraDoPico(l, j, parte, input, terminou) {
    const pico = dias[l.k].picos[j];
    if (!pico) return; // o pico saiu da tela e o navegador mandou blur ao campo dele
    const r = lerHora(input, pico[parte], terminou, config);
    if (!r) return;
    valor(() => {
      let v = r.valor;
      if (depoisDaMeiaNoite && v < dias[l.k].abre) v += 1440;
      if (depoisDaMeiaNoite && parte === 'fim' && v <= pico.inicio) v += 1440;
      for (const i of l.dias) dias[i].picos[j][parte] = v;
      escrever(input, v);
      nota(l, r);
    });
  }

  function montarPicos(l) {
    const d = dias[l.k];
    return [
      el('p', { class: 'ajuda' }, 'Faixas de pico (opcional): horas em que a loja precisa de mais gente'),
      ...d.picos.map((p, j) => {
        const id = `pico-${l.k}-${j}`;
        return el('div', { class: 'pico' },
          campoHora(`${id}-inicio`, 'Das', p.inicio, (i, t) => mudarHoraDoPico(l, j, 'inicio', i, t)),
          campoHora(`${id}-fim`, 'Às', p.fim, (i, t) => mudarHoraDoPico(l, j, 'fim', i, t)),
          campoNumero({ id: `${id}-pessoas`, rotulo: 'Pessoas', valor: p.pessoas, max: equipeMax, aoMudar: (i) => mudarPessoas(l, i, 'pessoas', j) }),
          el('button', {
            id: `${id}-remover`, type: 'button', class: 'botao-secundario',
            click: () => estrutura(() => l.dias.forEach((i) => dias[i].picos.splice(j, 1)), `pico-${l.k}-adicionar`),
          }, 'Remover faixa'));
      }),
      el('button', {
        id: `pico-${l.k}-adicionar`, type: 'button', class: 'botao-secundario',
        click: () => estrutura(() => {
          const novo = { inicio: d.abre, fim: Math.max(d.abre + gradeMin, Math.min(d.abre + 120, d.fecha)), pessoas: Math.min(d.pessoas + 1, equipeMax) };
          l.dias.forEach((i) => dias[i].picos.push({ ...novo }));
        }, `pico-${l.k}-adicionar`),
      }, 'Adicionar faixa de pico'),
    ];
  }

  // O almoço da linha: fecha-e-reabre ou revezamento; a mudança vale para todos os dias da linha.
  function montarAlmoco(l) {
    const k = l.k, { fechaAlmoco, almocoRevezamento } = almocos[k];
    const select = el('select', {
      id: `almoco-revezamento-${k}`,
      change: () => valor(() => l.dias.forEach((i) => { almocos[i].almocoRevezamento = Number(select.value); })),
    }, REVEZAMENTOS.map(([min, texto]) => el('option', { value: min, selected: min === almocoRevezamento }, texto)));
    const revezamento = campo(`almoco-revezamento-${k}`, 'Duração do almoço em revezamento', select, 'campo',
      el('p', { class: 'ajuda' }, 'cada pessoa almoça num horário, e a loja segue aberta'));
    revezamento.id = `campo-revezamento-${k}`;
    revezamento.hidden = fechaAlmoco !== null;
    return [montarFechaAlmoco({
      fechaAlmoco, config, sufixo: `-${k}`,
      aoMudar: (fa) => { valor(() => l.dias.forEach((i) => { almocos[i].fechaAlmoco = structuredClone(fa); })); revezamento.hidden = fa !== null; },
    }), revezamento];
  }

  function montarLinha(l) {
    const d = dias[l.k], k = l.k, em24h = d.abre === 0 && d.fecha === 1440;
    const partes = [el('legend', {}, l.nome),
      marcar(`fechado-${k}`, 'Fechado', !d.aberto, (fechado) => estrutura(() => l.dias.forEach((i) => { dias[i].aberto = !fechado; }), `fechado-${k}`))];
    if (d.aberto) {
      if (aberta24h) {
        partes.push(marcar(`dia24-${k}`, 'Aberta 24 horas', em24h, (liga) => estrutura(() => l.dias.forEach((i) => {
          dias[i].abre = liga ? 0 : 480; dias[i].fecha = liga ? 1440 : 1080;
        }), `dia24-${k}`)));
      }
      if (!(aberta24h && em24h)) {   // com a chave desligada, o dia guardado como 24 horas mostra as horas para ajustar
        partes.push(el('div', { class: 'horas' },
          campoHora(`abre-${k}`, 'Abre', d.abre, (i, t) => mudarHora(l, 'abre', i, t)),
          campoHora(`fecha-${k}`, 'Fecha', d.fecha, (i, t) => mudarHora(l, 'fecha', i, t), gradeMin,
            el('p', { id: `fecha-${k}-ajuda`, class: 'ajuda' }))));
      }
      if (almocos) partes.push(...montarAlmoco(l));
      if (comPessoasPorDia) {
        partes.push(campoNumero({ id: `pessoas-${k}`, rotulo: 'Pessoas ao mesmo tempo', valor: d.pessoas, max: equipeMax, aoMudar: (i) => mudarPessoas(l, i, 'pessoas') }));
      }
      if (comPicos) partes.push(...montarPicos(l));
    }
    partes.push(el('p', { id: `msg-${k}`, class: 'erro', role: 'alert' }), el('p', { id: `nota-${k}`, class: 'ajuda', role: 'status' }));
    atualizadores.push(() => {
      const ajuda = noCampo(`fecha-${k}-ajuda`);
      if (ajuda) ajuda.textContent = dias[k].fecha >= 1440 ? '(dia seguinte)' : '';
      mostrarErros(l);
    });
    return el('fieldset', { class: 'dia-horario' }, ...partes);
  }

  function desenhar() {
    atualizadores = [];
    const atalhos = el('div', { class: 'atalhos', role: 'group', 'aria-label': 'Tipos de negócio' },
      el('p', { class: 'ajuda' }, 'Para começar, toque no tipo do seu negócio e depois ajuste (opcional):'),
      config.atalhos.map((a) => el('button', {
        id: `atalho-${a.id}`, type: 'button', class: 'botao-secundario',
        click: async () => {
          if (atalhoApagaAjuste({ dias, horarioPorDia }, a.id, config) && !await confirmar({
            titulo: `Usar o horário de “${a.nome}” em todos os dias?`,
            texto: 'Os dias abertos e as horas de abrir e fechar passam a ser os desse tipo de negócio. O que foi ajustado à mão se perde. Não dá para desfazer.',
            acao: 'Usar este horário', destrutiva: true,
          })) return;
          estrutura(() => {
            ({ dias, horarioPorDia } = aplicarAtalho({ dias, horarioPorDia }, a.id, config));
            horarioPorDia ||= diasDiferemDaSegunda(dias, almocos); // almoços diferentes de terça a sexta não podem ficar escondidos
          }, `atalho-${a.id}`);
        },
      }, a.nome)));
    const porDia = marcar('horario-por-dia', 'Horário diferente em cada dia', horarioPorDia, async (liga) => {
      if (!liga && diasDiferemDaSegunda(dias, almocos) && !await confirmar({
        titulo: 'Usar o horário da segunda em todos os dias?',
        texto: 'De terça a sexta, as horas, o almoço e as faixas de pico passam a ser os da segunda-feira. O que foi ajustado nesses dias se perde. Não dá para desfazer.',
        acao: 'Usar o da segunda', destrutiva: true,
      })) { noCampo('horario-por-dia').checked = true; return; }
      estrutura(() => {
        horarioPorDia = liga;
        if (!liga) {
          for (let i = 1; i < 5; i++) { dias[i] = structuredClone(dias[0]); if (almocos) almocos[i] = structuredClone(almocos[0]); }
        }
      }, 'horario-por-dia');
    });
    // `antesDosDias` (um nó ou vários) fica entre "Horário diferente em cada dia" e os dias, a cada redesenho
    raiz.replaceChildren(atalhos, porDia, ...[antesDosDias].flat().filter(Boolean), ...linhas().map(montarLinha));
    atualizar();
  }

  desenhar();
  return raiz;
}

/** "A loja fecha para o almoço": um marcador e, marcado, a hora de fechar e a de reabrir. `sufixo` separa os ids quando há uma por dia. */
export function montarFechaAlmoco({ fechaAlmoco, config, aoMudar, sufixo = '' }) {
  let fa = structuredClone(fechaAlmoco);
  const raiz = el('div', { class: 'fecha-almoco' });
  const noCampo = (id) => raiz.querySelector(`[id="${id}${sufixo}"]`);

  function atualizar() {
    const erro = fa && erroDoAlmoco(fa, config);
    noCampo('almoco-msg').textContent = erro ? textoDoErro(erro, config) : '';
    for (const id of ['almoco-inicio', 'almoco-fim']) marcarErro(noCampo(id), Boolean(erro), `almoco-msg${sufixo}`);
  }
  function mudarHora(parte, input, terminou) {
    const r = lerHora(input, fa[parte], terminou, config);
    if (!r) return;
    fa[parte] = r.valor;
    escrever(input, r.valor);
    noCampo('almoco-nota').textContent = r.mudou ? textoDoArredondamento(r.valor) : '';
    atualizar();
    aoMudar(structuredClone(fa));
  }
  function desenhar() {
    raiz.replaceChildren(...[
      marcar(`fecha-almoco${sufixo}`, 'A loja fecha para o almoço', fa !== null, (liga) => {
        fa = liga ? { inicio: 720, fim: 780 } : null;
        desenhar();
        noCampo('fecha-almoco').focus({ preventScroll: true });
        aoMudar(structuredClone(fa));
      }),
      fa && el('div', { class: 'horas' },
        campoHora(`almoco-inicio${sufixo}`, 'Fecha às', fa.inicio, (i, t) => mudarHora('inicio', i, t)),
        campoHora(`almoco-fim${sufixo}`, 'Reabre às', fa.fim, (i, t) => mudarHora('fim', i, t))),
      el('p', { id: `almoco-msg${sufixo}`, class: 'erro', role: 'alert' }),
      el('p', { id: `almoco-nota${sufixo}`, class: 'ajuda', role: 'status' }),
    ].filter(Boolean));
    atualizar();
  }
  desenhar();
  return raiz;
}
