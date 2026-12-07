import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, linkDaConsultoria } from '../site/js/config.js';

test('link da consultoria', () => assert.equal(linkDaConsultoria(),
  'https://wa.me/5582988152767?text=Estou%20com%20d%C3%BAvida%20no%20Gerador%20de%20Escala%205x2%2C%20pode%20me%20ajudar%3F'));
test('atalhos conferidos por Antônio', () => {
  assert.deepEqual(CONFIG.atalhos.map((a) => a.nome), ['Loja', 'Mercadinho', 'Farmácia', 'Padaria',
    'Restaurante ou lanchonete', 'Salão ou barbearia', 'Oficina ou materiais de construção', 'Escritório']);
  const de = (id) => CONFIG.atalhos.find((a) => a.id === id).dias;
  assert.deepEqual(de('loja')[5], [480, 720]); assert.equal(de('loja')[6], null);
  assert.equal(de('restaurante')[0], null); assert.deepEqual(de('restaurante')[6], [660, 1380]);
  assert.deepEqual(de('salao')[5], [540, 1140]); assert.equal(de('escritorio')[5], null);
});
test('limites da conferência: folgas, domingos e pausa', () => {
  const { folgasNaSemana, domingosSeguidosMax, pausaAcimaDeMin } = CONFIG.limites;
  assert.deepEqual([folgasNaSemana, domingosSeguidosMax, pausaAcimaDeMin], [2, 2, 240]);
});
test('código do evento', () => assert.equal(CONFIG.codigoEvento,
  'd78b825b867dd362fa5b234ea54bb3d7667cfa1ce44ad0f89043c3840b41d582'));
test('feriados', () => assert.deepEqual(CONFIG.feriados,
  ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']));
test('textos fixos da spec', () => {
  const t = CONFIG.textos;
  assert.equal(t.lei, '42h por semana e 2 folgas desde 16/12/2026');
  assert.equal(t.feriado, 'feriado nacional: a escala trata como dia normal; confira a convenção coletiva');
  assert.equal(t.noturnoEmBreve, 'horário noturno chega numa próxima atualização');
  assert.equal(t.noturnoSuspenso, 'horário noturno indisponível nesta versão; seus dados estão guardados');
  assert.equal(t.desatualizada, 'desatualizada: a loja, as jornadas, a equipe ou as opções mudaram');
  assert.equal(t.semAcordo, 'sem acordo coletivo, cinco dias de 8 horas dão 40 horas; as 42 horas só cabem com acordo');
  assert.equal(t.virada, 'confira a virada com a escala que sua equipe cumpria antes');
  assert.equal(t.domingoNaSimulacao, 'consideramos uma folga no domingo a cada três semanas para cada pessoa');
  assert.equal(t.opcaoDomingo, 'Comércio: folga no domingo ao menos uma vez a cada três semanas');
  assert.equal(t.opcaoConvencao, 'Minha convenção coletiva permite passar de 8 horas por dia');
  assert.equal(t.novaVersao, 'Nova versão disponível, toque para atualizar');
  assert.equal(t.arredondamento, 'valores arredondados ao segundo; o total é calculado sobre os minutos de relógio e pode diferir em até 3 segundos da soma dos dias');
  assert.equal(t.avisoCurto, 'guia; confirme com o contador e o sindicato');
  assert.equal(t.fechoWhatsapp, 'Confiram e respondam OK');
  assert.equal(t.custoContador, 'custo estimado: R$ ____');
  assert.equal(t.abrirParaImprimir, 'Abrir para imprimir');
  assert.equal(t.consultoria, 'Falar com a consultoria');
  assert.equal(Object.keys(t).length, 17);
});
