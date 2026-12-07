import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dadosComEscala, entradas, lojaDoAtalho, pessoa } from './apoio/fixtures.js';
import { conferir } from '../site/js/motor/conferencia.js';
import { CONFIG } from '../site/js/config.js';
import { almocosIguais } from '../site/js/dados/formato.js';
import { textoDaFalta, textoDaFaltaDoDia, textoDoAchado, textoDoErro, textoDoArredondamento, textoDosErrosDaLoja, textosDaConferencia } from '../site/js/tela/mensagens.js';

test('texto da falta de gente', () => {
  assert.equal(textoDaFalta({ inicio: 660, fim: 900, faltam: 1 }), 'Falta 1 pessoa das 11h às 15h');
  assert.equal(textoDaFalta({ inicio: 690, fim: 900, faltam: 2 }), 'Faltam 2 pessoas das 11h30 às 15h');
  assert.equal(textoDaFalta({ inicio: 1320, fim: 1560, faltam: 1 }), 'Falta 1 pessoa das 22h às 2h');
});
test('as horas 0h e 1h pedem "da" e "à"', () => {
  assert.equal(textoDaFalta({ inicio: 1380, fim: 1500, faltam: 1 }), 'Falta 1 pessoa das 23h à 1h');
  assert.equal(textoDaFalta({ inicio: 60, fim: 300, faltam: 3 }), 'Faltam 3 pessoas da 1h às 5h');
  assert.equal(textoDaFalta({ inicio: 1320, fim: 1440, faltam: 1 }), 'Falta 1 pessoa das 22h à 0h');
});
test('os textos dos erros', () => {
  const esperado = {
    'nenhum-dia-aberto': 'a loja precisa abrir em pelo menos um dia',
    'fecha-antes-de-abrir': 'o fechamento precisa ser depois da abertura',
    'invade-o-dia-seguinte': 'o fechamento depois da meia-noite precisa acontecer antes da abertura do dia seguinte',
    'pico-fora-do-horario': 'a faixa de pico precisa ficar dentro do horário do dia',
    'almoco-curto': 'o fechamento para o almoço precisa ter pelo menos 1h',
    'almoco-longo': 'fechamento de mais de 2h não é aceito: a CLT pede acordo escrito para intervalo maior',
    'noturno-em-breve': 'horário noturno chega numa próxima atualização',
    'equipe-acima-do-limite': 'a equipe pode ter no máximo 30 pessoas',
    'fim-antes-do-inicio': 'a saída precisa ser depois da entrada',
    'intervalo-fora-do-turno': 'o almoço precisa ficar dentro do turno e terminar depois de começar',
  };
  for (const [codigo, texto] of Object.entries(esperado)) assert.equal(textoDoErro(codigo, CONFIG), texto, codigo);
});
test('texto do arredondamento', () => {
  assert.equal(textoDoArredondamento(510), 'horário arredondado para 08:30: a escala trabalha de meia em meia hora');
  assert.equal(textoDoArredondamento(855, 15), 'horário arredondado para 14:15: a escala trabalha de 15 em 15 minutos');
});

const eq = entradas(lojaDoAtalho('loja'), [pessoa('p1', { nome: 'Ana' })]);
const achado = (nivel, regra, dia, dados) => ({ nivel, regra, semana: 0, dia, pessoaId: 'p1', dados });
test('carga não preenchida', () => assert.equal(
  textoDoAchado(achado('info', 'carga-nao-preenchida', null, { trabalhoSetimos: 15120, cargaMin: 2400 }), eq), 'Ana: 36h de 40h nesta semana'));
test('dia sem descanso para valer como folga', () => {
  const t = textoDoAchado(achado('info', 'sem-turno-sem-descanso', 1, { horasLivresMin: 2040, faltouMin: 60 }), eq);
  assert.ok(t.startsWith('Ana')); assert.ok(t.endsWith('terça: 34h livres, faltou 1h para contar como folga'));
});
test('feriado usa o texto da spec', () => assert.ok(
  textoDoAchado({ nivel: 'aviso', regra: 'feriado', semana: 1, dia: 11, pessoaId: null, dados: { data: '2026-12-25' } }, eq).includes(CONFIG.textos.feriado)));
for (const [regra, dados] of [['repouso-semanal', { folgas: 1 }], ['limite-semanal', { trabalhoSetimos: 20160, limiteMin: 2520 }],
  ['limite-diario', { trabalhoSetimos: 3570, tetoMin: 480 }], ['descanso-11h', { livreMin: 600 }],
  ['intervalo-obrigatorio', { motivo: 'sem-intervalo' }], ['seis-horas-seguidas', { trechoSetimos: 2940 }],
  ['domingo-comercio', {}], ['noite-proibida', {}], ['dias-seguidos', { seguidos: 7 }], ['dia-indisponivel', {}]])
  test(`erro ${regra} diz a semana e a pessoa`, () => {
    const t = textoDoAchado(achado('erro', regra, regra === 'repouso-semanal' || regra === 'limite-semanal' ? null : 2, dados), eq);
    assert.ok(t.includes('Ana')); assert.match(t, /semana 1/i);
    if (regra !== 'repouso-semanal' && regra !== 'limite-semanal') assert.match(t, /quarta/i);
  });

test('os textos dos achados', () => {
  const sem = (nivel, regra, semana, dia, pessoaId, dados) => ({ nivel, regra, semana, dia, pessoaId, dados });
  const S1 = 'Semana 1, quarta 16/12, Ana: ';
  const tabela = [
    [achado('erro', 'repouso-semanal', null, { folgas: 1 }), 'Semana 1, Ana: tem só 1 folga na semana; o mínimo é 2'],
    [achado('erro', 'repouso-semanal', null, { folgas: 0 }), 'Semana 1, Ana: não tem folga na semana; o mínimo é 2'],
    [achado('erro', 'limite-semanal', null, { trabalhoSetimos: 20160, limiteMin: 2520 }), 'Semana 1, Ana: 48h de trabalho na semana; o limite é 42h'],
    [achado('erro', 'limite-diario', 2, { trabalhoSetimos: 3570, tetoMin: 480 }), `${S1}8h30 de trabalho no dia; o limite é 8h`],
    [achado('erro', 'limite-diario', 2, { trabalhoSetimos: 3420, tetoMin: 480 }), `${S1}8h08min34s de trabalho no dia; o limite é 8h`],
    [achado('erro', 'descanso-11h', 2, { livreMin: 600 }), `${S1}só 10h de descanso antes deste turno; o mínimo é 11h`],
    [achado('erro', 'intervalo-obrigatorio', 2, { motivo: 'sem-intervalo' }), `${S1}turno de mais de 6h sem almoço; o almoço é obrigatório`],
    [achado('erro', 'intervalo-obrigatorio', 2, { motivo: 'curto' }), `${S1}almoço com menos de 1h; o mínimo é 1h`],
    [achado('erro', 'intervalo-obrigatorio', 2, { motivo: 'longo' }), `${S1}almoço com mais de 2h; o máximo é 2h`],
    [achado('erro', 'intervalo-obrigatorio', 2, { motivo: 'jornada-curta' }), `${S1}turno de até 6h com almoço; nesse turno o almoço vira hora extra`],
    [achado('erro', 'seis-horas-seguidas', 2, { trechoSetimos: 2940 }), `${S1}7h de trabalho seguido sem intervalo; o máximo é 6h`],
    [achado('erro', 'domingo-comercio', 6, {}), 'Semana 1, domingo 20/12, Ana: 3º domingo seguido de trabalho; no comércio o máximo é 2 seguidos'],
    [achado('erro', 'noite-proibida', 2, {}), `${S1}turno entre 22h e 5h, e a pessoa está marcada como “não trabalha à noite”`],
    [achado('erro', 'dias-seguidos', 6, { seguidos: 8 }), 'Semana 1, domingo 20/12, Ana: 7º dia seguido de trabalho, numa sequência de 8; o máximo é 6 dias seguidos'],
    [achado('erro', 'dia-indisponivel', 2, {}), `${S1}trabalha num dia marcado como “não pode trabalhar”`],
    [achado('erro', 'dia-indisponivel', 2, { passaPara: 0 }), `${S1}o turno passa para segunda, dia marcado como “não pode trabalhar”`],
    [achado('aviso', 'acima-da-carga', null, { trabalhoSetimos: 18480, cargaEfetivaMin: 2400 }), 'Ana: 44h nesta semana, acima da carga de 40h'],
    [sem('aviso', 'feriado', 1, 11, null, { data: '2026-12-25' }), `sexta, 25/12: ${CONFIG.textos.feriado}`],
    [sem('aviso', 'falta-cobertura', 0, 0, null, { inicio: 660, fim: 900, faltam: 1 }), 'segunda, 14/12: Falta 1 pessoa das 11h às 15h'],
    [achado('info', 'carga-nao-preenchida', null, { trabalhoSetimos: 15120, cargaMin: 2400 }), 'Ana: 36h de 40h nesta semana'],
    [achado('info', 'folga-preferida', 2, {}), 'Ana, quarta: a folga preferida não foi atendida'],
    [achado('info', 'sem-turno-sem-descanso', 1, { horasLivresMin: 2040, faltouMin: 60 }), 'Ana, terça: 34h livres, faltou 1h para contar como folga'],
    [achado('info', 'pausa-15', 2, {}), 'Ana, quarta: turno de mais de 4h sem almoço; lembre da pausa de 15 minutos'],
  ];
  assert.equal(tabela.length, 23);
  for (const [a, texto] of tabela) assert.equal(textoDoAchado(a, eq), texto, a.regra);
  assert.equal(textoDoAchado(achado('erro', 'repouso-semanal', null, { folgas: 3 }), entradas(lojaDoAtalho('loja'), [pessoa('p1', { nome: 'Ana' })]), { ...CONFIG, limites: { ...CONFIG.limites, folgasNaSemana: 4 } }),
    'Semana 1, Ana: tem só 3 folgas na semana; o mínimo é 4');
});
test('pessoa sem nome, ou que não está na equipe, aparece como "Pessoa sem nome"', () => {
  const vazio = entradas(lojaDoAtalho('loja'), [pessoa('p1', { nome: '' })]);
  assert.ok(textoDoAchado(achado('info', 'folga-preferida', 2, {}), vazio).startsWith('Pessoa sem nome, quarta:'));
  assert.ok(textoDoAchado({ ...achado('erro', 'dia-indisponivel', 2, {}), pessoaId: 'p9' }, eq).includes('Pessoa sem nome'));
});

test('erro de horário repetido de segunda a sexta sai uma vez só, quando o horário é igual nos cinco dias', async () => {
  const { textoDosErrosDaLoja } = await import('../site/js/tela/mensagens.js');
  const l = lojaDoAtalho('loja');
  l.dias.forEach((d, i) => { if (i < 5) Object.assign(d, { aberto: true, abre: 600, fecha: 540 }); });
  l.horarioPorDia = false;
  assert.equal(textoDosErrosDaLoja(l), 'Segunda a sexta: o fechamento precisa ser depois da abertura');
  l.horarioPorDia = true;
  assert.equal(textoDosErrosDaLoja(l).split('; ').length, 5);
  assert.match(textoDosErrosDaLoja(l), /^Segunda: .*; Terça: /);
});

test('a falta do dia numa linha só: faixas separadas, encostadas juntas, da 1h', () => {
  const f = (inicio, fim, faltam = 1) => ({ inicio, fim, faltam });
  assert.equal(textoDaFaltaDoDia([f(420, 720), f(780, 1260, 2)]), 'Falta gente das 7h às 12h e das 13h às 21h');
  assert.equal(textoDaFaltaDoDia([f(420, 720), f(720, 1260, 2)]), 'Falta gente das 7h às 21h');
  assert.equal(textoDaFaltaDoDia([f(420, 480), f(540, 600), f(660, 720)]), 'Falta gente das 7h às 8h, das 9h às 10h e das 11h às 12h');
  assert.equal(textoDaFaltaDoDia([f(60, 300)]), 'Falta gente da 1h às 5h');
});

test('erro de almoço de um dia diz o dia', () => {
  const l = lojaDoAtalho('loja');
  l.horarioPorDia = false; l.almocoPorDia = true;
  l.almocos[1].fechaAlmoco = { inicio: 720, fim: 750 };
  assert.equal(textoDosErrosDaLoja(l), 'Terça: o fechamento para o almoço precisa ter pelo menos 1h');
  l.almocoPorDia = false;
  l.almocos = almocosIguais({ inicio: 720, fim: 750 }, 60);
  assert.equal(textoDosErrosDaLoja(l), 'o fechamento para o almoço precisa ter pelo menos 1h');
});

test('textos da conferência: erros com a semana, avisos com a semana, sem falta de gente', () => {
  const d = dadosComEscala();
  const t = d.escala.turnos.find((x) => x.intervalo);
  t.fim = t.inicio + 630;
  const e = { loja: d.loja, equipe: d.equipe, opcoes: d.opcoes, jornadas: d.jornadas };
  const achados = conferir(e, d.escala.turnos);
  const r = textosDaConferencia(achados, e);
  assert.deepEqual(r.erros, achados.filter((a) => a.nivel === 'erro').map((a) => textoDoAchado(a, e)));
  assert.ok(r.erros.some((x) => x.endsWith('de trabalho no dia; o limite é 8h')));
  assert.ok(r.avisos.length > 0, 'o caso de teste precisa ter aviso');
  assert.ok(r.avisos.every((x) => x.startsWith('Semana ')));
  assert.equal(r.avisos.length, achados.filter((a) => a.nivel === 'aviso' && a.regra !== 'falta-cobertura').length);
});

test('textos do 12x36: plantão de 12 h e descanso de 36 h', () => {
  const e = entradas(lojaDoAtalho('loja'), [pessoa('p1')]);
  assert.equal(textoDoAchado({ nivel: 'erro', regra: 'plantao-12h', semana: 0, dia: 0, pessoaId: 'p1', dados: { relogioMin: 750 } }, e),
    'Semana 1, segunda 14/12, p1: plantão de 12h30 de relógio; no 12x36 o máximo é 12h');
  assert.equal(textoDoAchado({ nivel: 'erro', regra: 'descanso-36h', semana: 0, dia: 1, pessoaId: 'p1', dados: { livreMin: 720 } }, e),
    'Semana 1, terça 15/12, p1: só 12h de descanso desde o plantão anterior; no 12x36 o mínimo é 36h');
});

test('almoço inválido igual de segunda a sexta, agrupado, sai uma vez só; diferente, cada dia diz o seu', () => {
  const l = lojaDoAtalho('loja');
  l.horarioPorDia = false; l.almocoPorDia = true;
  for (let i = 0; i < 5; i++) l.almocos[i].fechaAlmoco = { inicio: 720, fim: 750 };
  assert.equal(textoDosErrosDaLoja(l), 'Segunda a sexta: o fechamento para o almoço precisa ter pelo menos 1h');
  l.horarioPorDia = true;
  assert.equal(textoDosErrosDaLoja(l).split('; ').length, 5);
  l.horarioPorDia = false;
  l.almocos[2].fechaAlmoco = { inicio: 720, fim: 740 };
  assert.match(textoDosErrosDaLoja(l), /^Segunda: .*; Terça: .*; Quarta: /);
  assert.equal(textoDosErrosDaLoja(l).split('; ').length, 5);
});

test('o mesmo almoço nos 7 dias, com erro, sai uma vez só e sem dia; cópia com almoços diferentes diz os dias', () => {
  const l = lojaDoAtalho('loja');
  l.almocoPorDia = false;
  l.almocos = almocosIguais({ inicio: 720, fim: 750 }, 60);
  assert.equal(textoDosErrosDaLoja(l), 'o fechamento para o almoço precisa ter pelo menos 1h');
  l.almocos[4].fechaAlmoco = { inicio: 720, fim: 870 };
  assert.match(textoDosErrosDaLoja(l), /Sexta: fechamento de mais de/);
});
