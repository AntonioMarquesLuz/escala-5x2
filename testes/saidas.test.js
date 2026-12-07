import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classeDaFolha, modoDeImpressao, montarImpressao } from '../site/js/saidas/impressao.js';
import { folhaDoContador, folhasDaConferencia, partesDaFolhaDoContador } from '../site/js/saidas/folha-contador.js';
import { montarSemana } from '../site/js/motor/apresentacao.js';
import { listarArquivosDoSite, lerTexto } from './apoio/arquivos.js';
import { COM_NOTURNO, dadosComEscala, entradas, lojaTodosOsDias, pessoa, turno } from './apoio/fixtures.js';
import { almocosIguais } from '../site/js/dados/formato.js';

const ap = (x) => ({ ios: false, safari: false, atalho: false, embutido: false, ...x });
test('imagem só no atalho do iPhone', () => {
  assert.equal(modoDeImpressao(ap({ ios: true, safari: true, atalho: true })), 'imagem');
  assert.equal(modoDeImpressao(ap({ atalho: true })), 'normal'); assert.equal(modoDeImpressao(ap({})), 'normal');
});
test('folha do contador: horas e pessoas, nunca reais', () => {
  const f = folhaDoContador(dadosComEscala());
  assert.equal(f.custo, 'custo estimado: R$ ____'); assert.equal(f.faltas.length, 4);
  assert.match(f.faltas[0].texto, /^(sua equipe cobre o horário|falta pequena: |faltam )/);
  assert.doesNotMatch(JSON.stringify(f), /R\$\s*\d/);
  assert.ok(f.linhasEmBranco >= 4);
});
test('a regra da hora noturna só é listada com a chave ligada', () => {
  assert.equal(folhaDoContador(dadosComEscala()).regras.some((r) => /noturn/i.test(r)), false);
  assert.equal(folhaDoContador(dadosComEscala(), COM_NOTURNO).regras.some((r) => /noturn/i.test(r)), true);
});
test('com as regras da hora noturna, a folha do contador leva menos pautas, para caber numa página', () => {
  assert.equal(folhaDoContador(dadosComEscala()).linhasEmBranco, 6);
  assert.equal(folhaDoContador(dadosComEscala(), COM_NOTURNO).linhasEmBranco, 4);
});
test('nome nunca vai em endereço de link', () => {
  for (const arq of listarArquivosDoSite().filter((a) => a.startsWith('js/') && a !== 'js/config.js'))
    assert.doesNotMatch(lerTexto(arq), /wa\.me|encodeURIComponent|location\.href\s*=|window\.open/, arq);
});
test('a amostra de teste saiu do site', () => assert.equal(listarArquivosDoSite().includes('js/saidas/amostra.js'), false));

test('folha do contador: loja, horário, equipe e faltas da escala de teste', () => {
  const d = dadosComEscala(), f = folhaDoContador(d);
  assert.equal(f.titulo, 'Folha para o contador'); assert.equal(f.loja, 'Loja de teste');
  assert.deepEqual(f.horario, [
    'Segunda: 08:00 às 18:00, 1 pessoa ao mesmo tempo', 'Terça: 08:00 às 18:00, 1 pessoa ao mesmo tempo',
    'Quarta: 08:00 às 18:00, 1 pessoa ao mesmo tempo', 'Quinta: 08:00 às 18:00, 1 pessoa ao mesmo tempo',
    'Sexta: 08:00 às 18:00, 1 pessoa ao mesmo tempo', 'Sábado: 08:00 às 12:00, 1 pessoa ao mesmo tempo', 'Domingo: fechada']);
  assert.equal(f.equipe, undefined);
  assert.deepEqual(f.jornadas, ['Jornada padrão (5x2, até 40h por semana): 2 pessoas']);
  assert.deepEqual(f.faltas.map((x) => x.semana), ['Semana 1 · 14/12 a 20/12', 'Semana 2 · 21/12 a 27/12', 'Semana 3 · 28/12 a 03/01', 'Semana 4 · 04/01 a 10/01']);
  const e = { loja: d.loja, equipe: d.equipe, opcoes: d.opcoes, jornadas: d.jornadas };
  assert.deepEqual(f.faltas.map((x) => x.texto), [0, 1, 2, 3].map((s) => montarSemana(e, d.escala.turnos, s).resumo.frase));
  assert.equal(f.faltas[0].texto, 'falta pequena: 2h por semana');
  assert.equal(f.linhasEmBranco, 6);
  assert.deepEqual(f.rodape, { aviso: 'guia; confirme com o contador e o sindicato', assinatura: 'Taina Estenio — Gestão, Comunicação & Vendas' });
});
test('folha do contador: as regras são as da tabela, com os valores da configuração', () => {
  const d = dadosComEscala();
  assert.deepEqual(folhaDoContador(d).regras, [
    'Repouso semanal: 2 dias por semana (segunda a domingo); não precisam ser seguidos',
    'Limite semanal: 42h até 15/12/2027; 40h a partir de 16/12/2027',
    'Limite diário: 8h de trabalho',
    'Descanso entre jornadas: 11h seguidas',
    'Almoço: obrigatório em jornada acima de 6h; de 1h a 2h; não conta como trabalho',
    'Trabalho seguido sem intervalo: no máximo 6h',
    'Pausa de 15 minutos: em jornada acima de 4h e até 6h; aparece como lembrete no dia, não entra no cálculo de cobertura',
    'Domingo no comércio: ninguém trabalha mais de 2 domingos seguidos',
    'Descanso em volta da folga: um dia sem trabalho só conta como folga se houver 35h livres em volta dele (11h + 24h); dois dias seguidos, 59h',
    'Dias seguidos de trabalho: no máximo 6',
    'Salário: não pode ser reduzido',
  ]);
  d.opcoes.convencao = true; d.opcoes.domingoComercio = false;
  const r = folhaDoContador(d).regras;
  assert.equal(r[3], 'Acima de 8h por dia: até 8h24, com a opção de convenção coletiva ligada e só enquanto valer o limite de 42h');
  assert.equal(r.length, 11);
  assert.equal(r.some((x) => x.startsWith('Domingo no comércio')), false);
  const n = folhaDoContador(dadosComEscala(), COM_NOTURNO).regras;
  assert.deepEqual(n.slice(8, 10), [
    'Hora noturna: entre 22:00 e 05:00, cada 52min30s de relógio contam como 1 hora de trabalho',
    'Menor de 18 anos: não trabalha entre 22:00 e 05:00; aplicado a quem está marcado como "não trabalha à noite"']);
  assert.equal(n.length, 13);
});
test('folha do contador: faixa de pico, fechamento do almoço, pessoa fora da escala e loja sem nome', () => {
  const d = dadosComEscala();
  d.loja.nome = ''; d.loja.dias[0].picos = [{ inicio: 660, fim: 840, pessoas: 3 }];
  d.loja.almocos = almocosIguais({ inicio: 720, fim: 810 }, 60); d.equipe[1].foraDaEscala = true;
  const f = folhaDoContador(d);
  assert.equal(f.loja, 'Loja');
  assert.equal(f.horario[0], 'Segunda: 08:00 às 18:00, 1 pessoa ao mesmo tempo; das 11:00 às 14:00, 3 pessoas');
  assert.equal(f.horario[7], 'Fecha para o almoço das 12:00 às 13:30');
  assert.deepEqual(f.jornadas, ['Jornada padrão (5x2, até 40h por semana): 1 pessoa']);
});
test('folha do contador: uma linha por jornada em uso', () => {
  const d = dadosComEscala();
  d.jornadas.push({ id: 'j2', nome: 'Meio período', tipo: '5x2', semanalH: 37.5 }, { id: 'j3', nome: 'Sem ninguém', tipo: '5x2', semanalH: 20 });
  d.equipe[1].jornadas[0].jornadaId = 'j2'; d.equipe.push(pessoa('p3', { foraDaEscala: true }));
  assert.deepEqual(folhaDoContador(d).jornadas, ['Jornada padrão (5x2, até 40h por semana): 1 pessoa', 'Meio período (5x2, até 37h30 por semana): 1 pessoa']);
  d.equipe[0].jornadas.push({ desde: '2026-12-28', jornadaId: 'j2', rodizio: 0 });
  assert.deepEqual(folhaDoContador(d).jornadas, ['Jornada padrão (5x2, até 40h por semana): 1 pessoa', 'Meio período (5x2, até 37h30 por semana): 2 pessoas']);
  assert.deepEqual(partesDaFolhaDoContador(folhaDoContador(d))[1], { titulo: 'Equipe', linhas: folhaDoContador(d).jornadas, emBranco: 0 });
});
test('folha do contador: com a convenção a jornada de 40 h mostra o máximo efetivo (42h antes da virada)', () => {
  const d = dadosComEscala(); d.opcoes.convencao = true;
  assert.deepEqual(folhaDoContador(d).jornadas, ['Jornada padrão (5x2, até 42h por semana): 2 pessoas']);
  d.opcoes.primeiraSemana = '2027-12-20';
  assert.deepEqual(folhaDoContador(d).jornadas, ['Jornada padrão (5x2, até 40h por semana): 2 pessoas']);
});
test('folha do contador: fechamento só num dia vai na linha do dia', () => {
  const d = dadosComEscala(); d.loja.almocos[2].fechaAlmoco = { inicio: 720, fim: 810 };
  const f = folhaDoContador(d);
  assert.equal(f.horario[2], 'Quarta: 08:00 às 18:00, 1 pessoa ao mesmo tempo; fecha para o almoço das 12:00 às 13:30');
  assert.equal(f.horario.length, 7);
});
test('folha do contador: loja aberta 24 horas', () => {
  const d = dadosComEscala(); d.loja = lojaTodosOsDias('00:00', '00:00', 2);
  assert.equal(folhaDoContador(d, COM_NOTURNO).horario[0], 'Segunda: aberta 24 horas, 2 pessoas ao mesmo tempo');
});
test('folha do contador: fechamento depois da meia-noite é do dia seguinte', () => {
  const d = dadosComEscala(); d.loja = lojaTodosOsDias('18:00', '02:00', 2);
  d.loja.dias[1].fecha = 1440;
  const f = folhaDoContador(d, COM_NOTURNO);
  assert.equal(f.horario[0], 'Segunda: 18:00 às 02:00 (dia seguinte), 2 pessoas ao mesmo tempo');
  assert.equal(f.horario[1], 'Terça: 18:00 às 00:00 (dia seguinte), 2 pessoas ao mesmo tempo');
});
test('folha do contador não muda o que recebe', () => {
  const d = dadosComEscala(), copia = structuredClone(d);
  partesDaFolhaDoContador(folhaDoContador(d));
  assert.deepEqual(d, copia);
});
test('as partes da folha do contador, na ordem da folha', () => {
  const partes = partesDaFolhaDoContador(folhaDoContador(dadosComEscala()));
  assert.deepEqual(partes.map((p) => [p.titulo, p.linhas.length, p.emBranco]), [
    ['Horário da loja', 7, 0], ['Equipe', 1, 0], ['Horas que faltam por semana', 5, 0],
    ['Regras que a ferramenta aplicou', 11, 0], ['Dúvidas', 0, 6]]);
  assert.deepEqual(partes[2].linhas, [
    'Semana 1 · 14/12 a 20/12: falta pequena: 2h por semana', 'Semana 2 · 21/12 a 27/12: falta pequena: 2h por semana',
    'Semana 3 · 28/12 a 03/01: falta pequena: 2h por semana', 'Semana 4 · 04/01 a 10/01: falta pequena: 2h por semana',
    'custo estimado: R$ ____']);
});
test('a folha impressa é A4 deitado e só entra na impressão', () => {
  assert.ok(lerTexto('index.html').includes('<link rel="stylesheet" href="css/impressao.css" media="print">'));
  assert.ok(lerTexto('css/impressao.css').includes('@page { size: A4 landscape; margin: 10mm; }'));
  assert.ok(!lerTexto('css/impressao.css').includes('.topo img'));
});

/** Roda `f` com um document falso que guarda tag, atributos e filhos; o texto é filho do tipo string. */
function comDomFalso(f) {
  const guardado = globalThis.document;
  const cria = (tag) => ({ tag, atributos: {}, filhos: [],
    setAttribute(k, v) { this.atributos[k] = String(v); }, addEventListener() {}, append(...fs) { this.filhos.push(...fs); } });
  globalThis.document = { createElement: cria, createElementNS: (_, tag) => cria(tag) };
  try { return f(); } finally { globalThis.document = guardado; }
}
const achar = (no, teste) => (typeof no === 'string' ? [] : [...(teste(no) ? [no] : []), ...no.filhos.flatMap((n) => achar(n, teste))]);
const texto = (no) => (typeof no === 'string' ? no : no.filhos.map(texto).join(''));
const classe = (c) => (n) => (n.atributos.class ?? '').split(' ').includes(c);

test('folha impressa sem logo e com o cabeçalho novo', () => {
  const noite = entradas(lojaTodosOsDias('00:00', '00:00'), [pessoa('p1', { nome: 'Maria Aparecida dos Santos' })]);
  noite.loja.nome = 'Boteco Teste';
  const turnos = [0, 1, 2, 3, 4].map((d) => turno('p1', d, '18:00', '02:00', ['21:00', '22:00']));
  const dados = { loja: noite.loja, equipe: noite.equipe, opcoes: noite.opcoes, jornadas: noite.jornadas, escala: { turnos } };
  comDomFalso(() => {
    const raiz = montarImpressao(dados, { comFolhaDoContador: true }, COM_NOTURNO);
    assert.equal(achar(raiz, (n) => n.tag === 'img').length, 0);
    const folha = achar(raiz, classe('folha'))[0];
    const [topo] = achar(folha, classe('topo'));
    assert.match(texto(topo), /Boteco Teste/); assert.match(texto(topo), /Escala da semana 1/); assert.match(texto(topo), /14\/12 a 20\/12\/2026/);
    const dias = achar(folha, (n) => n.tag === 'th' && n.atributos.scope === 'col' && achar(n, classe('dia')).length === 1);
    assert.equal(dias.length, 7);
    assert.equal(texto(achar(dias[0], classe('dia'))[0]), 'SEG'); assert.equal(texto(achar(dias[0], classe('data'))[0]), '14/12');
    const [conta] = achar(folha, classe('conta'));
    const [celula] = conta.filhos;
    assert.equal(celula.tag, 'td'); assert.equal(celula.atributos.colspan, '7'); assert.ok(texto(celula).startsWith('Hora noturna: '));
    const horas = achar(folha, classe('hora')), foras = achar(folha, classe('fora'));
    assert.equal(texto(horas[0]), '18:00–02:00'); assert.equal(achar(folha, classe('almoco')).length, horas.length);
    assert.equal(horas.length + foras.length, 7); assert.ok(foras.every((f) => texto(f) === texto(f).toUpperCase()));
    const [pessoaTh] =achar(folha, (n) => n.tag === 'th' && n.atributos.scope === 'row');
    assert.equal(pessoaTh.atributos.rowspan, '2');
    // o contador leva o mesmo topo
    assert.match(texto(achar(achar(raiz, classe('contador'))[0], classe('topo'))[0]), /Boteco Teste/);
  });
});

test('a folha impressa aperta pelo número de linhas: pessoas mais contas da hora noturna', () => {
  const folha = (pessoas, comConta) => ({ linhas: Array.from({ length: pessoas }, (_, i) => ({ noturno: i < comConta ? 'Hora noturna: x' : null })) });
  assert.equal(classeDaFolha(folha(3, 3)), 'folha'); // 6 linhas
  assert.equal(classeDaFolha(folha(6, 0)), 'folha');
  assert.equal(classeDaFolha(folha(4, 3)), 'folha apertada'); // 7 linhas
  assert.equal(classeDaFolha(folha(7, 7)), 'folha apertada'); // o bar: 7 pessoas, todas com hora noturna
  assert.equal(classeDaFolha(folha(7, 0)), 'folha apertada');
  assert.equal(classeDaFolha(folha(10, 0)), 'folha apertada');
  assert.equal(classeDaFolha(folha(11, 0)), 'folha apertada muito-apertada');
});

test('conferência sem nada: uma folha que diz isso', () => {
  const folhas = folhasDaConferencia(dadosComEscala(), { erros: [], avisos: [] });
  assert.equal(folhas.length, 1);
  assert.equal(folhas[0].titulo, 'Conferência da escala');
  assert.deepEqual(folhas[0].partes, [{ titulo: 'Erros da conferência', linhas: ['Nenhum erro nem aviso na conferência.'], emBranco: 0 }]);
});
test('conferência em várias folhas: erros antes dos avisos, título numerado', () => {
  const erros = Array.from({ length: 13 }, (_, i) => `erro ${i + 1}`), avisos = ['aviso 1', 'aviso 2'];
  const folhas = folhasDaConferencia(dadosComEscala(), { erros, avisos });
  assert.equal(folhas.length, 2);
  assert.equal(folhas[0].titulo, 'Conferência da escala (1 de 2)');
  assert.equal(folhas[1].titulo, 'Conferência da escala (2 de 2)');
  assert.deepEqual(folhas[0].partes.map((p) => [p.titulo, p.linhas.length]), [['Erros da conferência', 12]]);
  assert.deepEqual(folhas[1].partes.map((p) => [p.titulo, p.linhas.length]), [['Erros da conferência', 1], ['Avisos da conferência', 2]]);
  assert.deepEqual(folhas[1].partes[1].linhas, avisos);
  assert.equal(folhas[0].loja, 'Loja de teste');
  assert.deepEqual(folhas[0].rodape, folhaDoContador(dadosComEscala()).rodape);
});
test('impressão do rascunho: marca no topo e no pé de toda folha', () => {
  const MARCA = 'RASCUNHO — sem valor legal';
  comDomFalso(() => {
    const raiz = montarImpressao(dadosComEscala(), { comFolhaDoContador: false, rascunho: { erros: ['Semana 1, segunda 14/12, p1: x'], avisos: [] } });
    const folhas = achar(raiz, classe('folha'));
    assert.equal(folhas.length, 6);
    assert.ok(texto(folhas[0]).includes('Folha para o contador'));
    assert.ok(texto(folhas[1]).includes('Semana 1, segunda 14/12, p1: x'));
    assert.ok(texto(folhas[2]).includes('Escala da semana 1'));
    for (const f of folhas) {
      assert.ok(texto(achar(f, classe('topo'))[0]).includes(MARCA));
      assert.ok(texto(achar(f, classe('pe'))[0]).includes(MARCA));
    }
  });
});
test('a folha do contador sem rascunho não muda', () => {
  const d = dadosComEscala();
  assert.equal(partesDaFolhaDoContador(folhaDoContador(d)).length, 5);
  comDomFalso(() => assert.ok(!texto(montarImpressao(d, { comFolhaDoContador: true })).includes('RASCUNHO')));
});
test('só a folha da conferência impressa leva a classe "conferencia"; a do contador oficial não', () => {
  comDomFalso(() => {
    const d = dadosComEscala();
    const oficial = achar(montarImpressao(d, { comFolhaDoContador: true }), classe('contador'));
    assert.equal(oficial.length, 1);
    assert.ok(!classe('conferencia')(oficial[0]));
    const raiz = montarImpressao(d, { comFolhaDoContador: false, rascunho: { erros: ['x'], avisos: [] } });
    const folhas = achar(raiz, classe('contador'));
    assert.equal(folhas.length, 2);
    assert.ok(!classe('conferencia')(folhas[0]), 'a folha do contador do rascunho segue igual');
    assert.ok(classe('conferencia')(folhas[1]), 'a da conferência leva a classe');
  });
  const css = lerTexto('css/impressao.css');
  assert.match(css, /\.conferencia \.colunas section \{ break-inside: auto/);
  assert.match(css, /\.conferencia li \{ break-inside: avoid/);
});
test('folha do contador: a jornada 12x36 diz o plantão e o intervalo', () => {
  const d = dadosComEscala();
  const plantao = { id: 'j2', nome: 'Plantão', tipo: '12x36', entrada: 420, indenizado: false };
  d.jornadas.push(plantao);
  d.loja.inicioDoCiclo = '2026-12-14';
  d.equipe[1].jornadas[0].jornadaId = 'j2';
  assert.deepEqual(folhaDoContador(d).jornadas,
    ['Jornada padrão (5x2, até 40h por semana): 1 pessoa', 'Plantão (12x36, das 07:00 às 19:00, intervalo de 1h): 1 pessoa']);
  Object.assign(plantao, { indenizado: true, entrada: 1140 });
  assert.equal(folhaDoContador(d).jornadas[1], 'Plantão (12x36, das 19:00 às 07:00, intervalo indenizado): 1 pessoa');
});
test('folha do contador: a regra do 12x36 só entra com jornada 12x36 em uso, e tira uma pauta', () => {
  const d = dadosComEscala(), base = folhaDoContador(d);
  assert.equal(base.regras.some((r) => r.startsWith('12x36')), false);
  d.jornadas.push({ id: 'j2', nome: 'Plantão', tipo: '12x36', entrada: 420, indenizado: false });
  assert.equal(folhaDoContador(d).regras.some((r) => r.startsWith('12x36')), false); // sem ninguém nela
  d.loja.inicioDoCiclo = '2026-12-14';
  d.equipe[1].jornadas[0].jornadaId = 'j2';
  const f = folhaDoContador(d);
  assert.equal(f.regras.length, base.regras.length + 1);
  assert.equal(f.regras.at(-1), '12x36: plantão de até 12h de relógio e 36h de descanso entre plantões; intervalo de 1h, salvo se indenizado; trecho sem intervalo medido pelo relógio; não valem o limite diário e semanal, as 2 folgas, o domingo do comércio e os dias seguidos; exige acordo escrito (art. 59-A da CLT)');
  assert.equal(f.linhasEmBranco, base.linhasEmBranco - 1);
  assert.deepEqual(f.regras.slice(0, -1), base.regras);
  assert.equal(folhaDoContador(d, COM_NOTURNO).linhasEmBranco, 3);
});
