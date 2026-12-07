export const CONFIG = {
  limites: { semanalMin: 2520, semanalDepoisMin: 2400, viradaDoLimite: '2027-12-16',
             diarioMin: 480, diarioConvencaoMin: 504, descansoMin: 660,
             almocoMin: 60, almocoMaxMin: 120, seguidasMaxMin: 360, turnoMinimoMin: 240,
             meioPeriodoMaxMin: 1800, tempoIntegralH: 40, cargaMinH: 4, jornadaMaxH: 42, jornadasMax: 30,
             equipeMax: 30, semanas: 4, gradeMin: 30, gradeNoiteMin: 15, noiteInicio: 1320, noiteFim: 300,
             copiaMaxBytes: 1048576, folgasNaSemana: 2, cicloMaxSemanas: 8, domingosSeguidosMax: 2, pausaAcimaDeMin: 240,
             plantaoMin: 720, descanso12x36Min: 2160, intervalo12x36Min: 60 },
  noturno: true,                        // a chave única do horário noturno (§4)
  leituras: { prorrogacao: true, descansoFolgaHoras: 24, maxDiasSeguidos: 6,
              intervaloPelaHoraConvertida: true },
  atalhos: [                            // dias: [abre, fecha] ou null, de segunda a domingo
    { id: 'loja',        nome: 'Loja',                                dias: [[480,1080],[480,1080],[480,1080],[480,1080],[480,1080],[480,720],null] },
    { id: 'mercadinho',  nome: 'Mercadinho',                          dias: Array(7).fill([420,1260]) },
    { id: 'farmacia',    nome: 'Farmácia',                            dias: Array(7).fill([480,1320]) },
    { id: 'padaria',     nome: 'Padaria',                             dias: Array(7).fill([360,1200]) },
    { id: 'restaurante', nome: 'Restaurante ou lanchonete',           dias: [null,[660,1380],[660,1380],[660,1380],[660,1380],[660,1380],[660,1380]] },
    { id: 'salao',       nome: 'Salão ou barbearia',                  dias: [null,[540,1140],[540,1140],[540,1140],[540,1140],[540,1140],null] },
    { id: 'oficina',     nome: 'Oficina ou materiais de construção',  dias: [[480,1080],[480,1080],[480,1080],[480,1080],[480,1080],[480,720],null] },
    { id: 'escritorio',  nome: 'Escritório',                          dias: [[480,1080],[480,1080],[480,1080],[480,1080],[480,1080],null,null] },
  ],
  feriados: ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'],
  codigoEvento: 'd78b825b867dd362fa5b234ea54bb3d7667cfa1ce44ad0f89043c3840b41d582',
  whatsapp: { numero: '5582988152767', mensagem: 'Estou com dúvida no Gerador de Escala 5x2, pode me ajudar?' },
  textos: {
    lei: '42h por semana e 2 folgas desde 16/12/2026',
    feriado: 'feriado nacional: a escala trata como dia normal; confira a convenção coletiva',
    noturnoEmBreve: 'horário noturno chega numa próxima atualização',
    noturnoSuspenso: 'horário noturno indisponível nesta versão; seus dados estão guardados',
    desatualizada: 'desatualizada: a loja, as jornadas, a equipe ou as opções mudaram',
    semAcordo: 'sem acordo coletivo, cinco dias de 8 horas dão 40 horas; as 42 horas só cabem com acordo',
    virada: 'confira a virada com a escala que sua equipe cumpria antes',
    domingoNaSimulacao: 'consideramos uma folga no domingo a cada três semanas para cada pessoa',
    opcaoDomingo: 'Comércio: folga no domingo ao menos uma vez a cada três semanas',
    opcaoConvencao: 'Minha convenção coletiva permite passar de 8 horas por dia',
    novaVersao: 'Nova versão disponível, toque para atualizar',
    arredondamento: 'valores arredondados ao segundo; o total é calculado sobre os minutos de relógio e pode diferir em até 3 segundos da soma dos dias',
    avisoCurto: 'guia; confirme com o contador e o sindicato',
    fechoWhatsapp: 'Confiram e respondam OK',
    custoContador: 'custo estimado: R$ ____',
    abrirParaImprimir: 'Abrir para imprimir',
    consultoria: 'Falar com a consultoria',
  },
};

export function linkDaConsultoria(config = CONFIG) {
  return `https://wa.me/${config.whatsapp.numero}?text=${encodeURIComponent(config.whatsapp.mensagem)}`;
}
