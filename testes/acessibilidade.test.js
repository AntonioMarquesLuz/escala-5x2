import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTexto, listarArquivosDoSite } from './apoio/arquivos.js';

test('toda imagem da página tem texto alternativo', () => {
  for (const img of lerTexto('index.html').match(/<img\b[^>]*>/g) ?? []) assert.match(img, /\salt="/);
});
test('foco nunca é escondido', () => {
  for (const arq of listarArquivosDoSite().filter((a) => a.endsWith('.css')))
    assert.doesNotMatch(lerTexto(arq), /outline\s*:\s*(none|0)\b/, arq);
});
test('movimento reduzido e regiões da página', () => {
  assert.match(lerTexto('css/tema.css'), /prefers-reduced-motion:\s*reduce/);
  const html = lerTexto('index.html');
  for (const t of ['<header', '<main id="tela"', '<footer', 'Pular para o conteúdo']) assert.ok(html.includes(t), t);
});

test('o toque na linha da pessoa diz função, horário, conta e erros; a frase do feriado cabe nos dois modos', async () => {
  const { nomeDoToque, fraseDosFeriados } = await import('../site/js/tela/vista-escala.js');
  const dia = { longo: 'Sexta-feira', data: '25/12' };
  const l = { nome: 'Ana', funcao: 'Caixa', tipo: 'trabalho', horario: '08:00–17:00', almoco: 'almoço 12:00–13:00', conta: '9h = 8h' };
  assert.equal(nomeDoToque(l, dia), 'Ana, Caixa, Sexta-feira 25/12: 08:00–17:00, almoço 12:00–13:00, 9h = 8h');
  assert.match(nomeDoToque({ ...l, funcao: '', conta: null }, dia, 2), /^Ana, Sexta-feira 25\/12: 08:00–17:00, almoço 12:00–13:00, 2 erros$/);
  assert.match(nomeDoToque({ nome: 'Ana', funcao: '', tipo: 'folga' }, dia, 1), /: Folga, 1 erro$/);
  assert.equal(fraseDosFeriados([{ longo: 'Sexta', data: '25/12' }]), 'Feriado nesta semana: Sexta, 25/12');
  assert.equal(fraseDosFeriados([{ longo: 'Sexta', data: '25/12' }, { longo: 'Sábado', data: '26/12' }], 'ver convenção'),
    'Feriados nesta semana: Sexta, 25/12 e Sábado, 26/12 (ver convenção)');
});

test('a célula da tabela diz o motivo de cada erro, depois da contagem', async () => {
  const { nomeDoToque } = await import('../site/js/tela/vista-escala.js');
  const dia = { longo: 'Sexta-feira', data: '25/12' }, l = { nome: 'Ana', funcao: '', tipo: 'folga' };
  assert.match(nomeDoToque(l, dia, 1, ['só 9h de descanso']), /: Folga, 1 erro: só 9h de descanso$/);
  assert.match(nomeDoToque(l, dia, 2, ['um motivo', 'outro motivo']), /: Folga, 2 erros: um motivo. outro motivo$/);
  assert.match(nomeDoToque(l, dia, 1), /: Folga, 1 erro$/);
});
test('na tabela, o botão da célula com erro leva o motivo do erro no nome; o cartão não repete', async () => {
  const { dadosComEscala } = await import('./apoio/fixtures.js');
  const { situacaoDaEscala } = await import('../site/js/dados/situacao.js');
  const { corpoDoAchado } = await import('../site/js/tela/mensagens.js');
  const { montarVista } = await import('../site/js/tela/vista-escala.js');
  const { CONFIG } = await import('../site/js/config.js');
  const d = dadosComEscala(), hoje = new Date(2026, 11, 14, 9);
  const t = d.escala.turnos.find((x) => x.intervalo); t.fim = t.inicio + 630;
  const achados = situacaoDaEscala(d, hoje).achados.filter((a) => a.nivel === 'erro' && a.pessoaId === t.pessoaId && a.dia === t.dia);
  assert.ok(achados.length > 0);
  const guardado = globalThis.document;
  const cria = (tag) => ({
    tag, atributos: {}, filhos: [],
    setAttribute(k, v) { this.atributos[k] = String(v); }, addEventListener() {}, append(...f) { this.filhos.push(...f); },
  });
  globalThis.document = { createElement: cria, createElementNS: (_, tag) => cria(tag) };
  try {
    const ctx = { config: CONFIG, tela: { semana: Math.floor(t.dia / 7), dia: 0 }, redesenhar() {} };
    const nos = montarVista(ctx, { loja: d.loja, equipe: d.equipe, opcoes: d.opcoes, jornadas: d.jornadas }, d.escala.turnos, { aoTocarNoDia() {}, achados });
    const achar = (no, teste) => (typeof no === 'string' ? [] : [...(teste(no) ? [no] : []), ...no.filhos.flatMap((f) => achar(f, teste))]);
    const celula = nos.flatMap((n) => achar(n, (x) => x.atributos.id === `celula-${t.pessoaId}-${t.dia % 7}`));
    assert.equal(celula.length, 1);
    for (const a of achados) assert.ok(celula[0].atributos['aria-label'].includes(corpoDoAchado(a, CONFIG)));
    const toque = nos.flatMap((n) => achar(n, (x) => x.atributos.id === `toque-${t.pessoaId}-${t.dia % 7}`));
    assert.ok(toque.every((b) => !b.atributos['aria-label'].includes(corpoDoAchado(achados[0], CONFIG))));
  } finally { globalThis.document = guardado; }
});

test('a marca de erro da aba é pequena, fica no canto e usa o creme na aba escolhida', () => {
  const css = lerTexto('css/base.css');
  for (const trecho of [
    '.abas .marca-erro .icone { width: var(--tamanho-icone-marca);',
    '.abas [role="tab"][aria-selected="true"] .marca-erro { color: var(--cor-primario-texto); }',
  ]) assert.ok(css.includes(trecho), trecho);
  assert.ok(lerTexto('css/tema.css').includes('--tamanho-icone-marca: 0.75rem;'));
});
test('a chave quebra o rótulo e desce o estado com a chave em vez de alargar a tela', () => {
  const base = lerTexto('css/base.css');
  assert.ok(base.includes('.chave { display: flex; flex-wrap: wrap;'));
  // estado e chave num grupo só, que desce inteiro para o fim da linha de baixo
  assert.ok(base.includes('.chave-controle { display: flex; align-items: center; gap: var(--espaco-3); margin-left: auto; min-width: 0; }'));
  assert.ok(base.includes('.chave .estado { width: var(--espaco-6); min-width: min-content;'));
  for (const arq of ['js/tela/ajuste.js', 'js/tela/passo-equipe.js']) assert.match(lerTexto(arq), /el\('span', \{ class: 'chave-controle' \}, estado, /, arq);
  assert.ok(lerTexto('css/telas.css').includes('.chave > :first-child { flex: 1 1 0; }'));
});

test('na tabela, a célula de trabalho mostra só as horas do dia; o horário e o almoço vão no title e no nome', async () => {
  const { dadosComEscala } = await import('./apoio/fixtures.js');
  const { montarVista } = await import('../site/js/tela/vista-escala.js');
  const { medirTurno, formatarTrabalho } = await import('../site/js/motor/tempo.js');
  const { CONFIG } = await import('../site/js/config.js');
  const d = dadosComEscala();
  const t = d.escala.turnos.find((x) => x.intervalo);
  const guardado = globalThis.document;
  const cria = (tag) => ({
    tag, atributos: {}, filhos: [],
    setAttribute(k, v) { this.atributos[k] = String(v); }, addEventListener() {}, append(...f) { this.filhos.push(...f); },
  });
  globalThis.document = { createElement: cria, createElementNS: (_, tag) => cria(tag) };
  const achar = (no, teste) => (typeof no === 'string' ? [] : [...(teste(no) ? [no] : []), ...no.filhos.flatMap((f) => achar(f, teste))]);
  const texto = (no) => (typeof no === 'string' ? no : no.filhos.map(texto).join(''));
  const faixa = (f) => `${String(Math.floor(f / 60) % 24).padStart(2, '0')}:${String(f % 60).padStart(2, '0')}`;
  const horario = `${faixa(t.inicio)}–${faixa(t.fim)}`, almoco = `almoço ${faixa(t.intervalo.inicio)}–${faixa(t.intervalo.fim)}`;
  const monta = (turnos, aoTocarNoDia) => montarVista({ config: CONFIG, tela: { semana: Math.floor(t.dia / 7), dia: t.dia % 7 }, redesenhar() {} },
    { loja: d.loja, equipe: d.equipe, opcoes: d.opcoes, jornadas: d.jornadas }, turnos, { aoTocarNoDia, achados: [] });
  const porId = (nos, id) => nos.flatMap((n) => achar(n, (x) => x.atributos.id === id));
  try {
    const nos = monta(d.escala.turnos, () => {});
    const [celula] = porId(nos, `celula-${t.pessoaId}-${t.dia % 7}`);
    assert.equal(texto(celula), formatarTrabalho(medirTurno(t, CONFIG).setimos));
    assert.ok(!texto(celula).includes(horario));
    assert.equal(celula.atributos.title, `${horario} · ${almoco}`);
    assert.ok(celula.atributos['aria-label'].includes(horario) && celula.atributos['aria-label'].includes(almoco));
    // o que se vê ("8h") está no nome do botão (rótulo no nome), depois do horário e do almoço
    assert.ok(celula.atributos['aria-label'].includes(`${texto(celula)} de trabalho`));

    // folga: etiqueta, sem horas
    const etiqueta = nos.flatMap((n) => achar(n, (x) => x.atributos.class === 'etiqueta folga'))[0];
    assert.equal(texto(etiqueta), 'Folga');

    // sem almoço: title só com o horário
    const semAlmoco = d.escala.turnos.map((x) => (x === t ? { ...x, intervalo: null } : x));
    const [c2] = porId(monta(semAlmoco, () => {}), `celula-${t.pessoaId}-${t.dia % 7}`);
    assert.equal(c2.atributos.title, horario);

    // sem botão (Simular rápido, escala suspensa): o td mostra horário e almoço, sem title; as horas só ficam no botão
    const sem = monta(d.escala.turnos);
    assert.equal(sem.flatMap((n) => achar(n, (x) => x.atributos.class === 'celula')).length, 0);
    const tds = sem.flatMap((n) => achar(n, (x) => x.tag === 'td' && texto(x).includes(horario)));
    assert.ok(tds.length >= 1);
    assert.equal(texto(tds[0]), `${horario}${almoco}`);
    assert.equal(tds[0].atributos.title, undefined);
    assert.ok(!texto(tds[0]).includes(formatarTrabalho(medirTurno(t, CONFIG).setimos)));

    // celular: o cartão do dia segue com horário e almoço completos
    const [toque] = porId(nos, `toque-${t.pessoaId}-${t.dia % 7}`);
    assert.ok(texto(toque).includes(horario.split('–')[0]) && texto(toque).includes(horario.split('–')[1]));
    assert.ok(texto(toque).includes(almoco.replace(/^almoço /, '')));
    assert.ok(!toque.atributos['aria-label'].includes('de trabalho'));
  } finally { globalThis.document = guardado; }
});
