import { CONFIG } from '../config.js';
import { folgasDaPessoa } from './folgas.js';
import { calcularCobertura } from './cobertura.js';
import { fraseDeDecisao } from './veredito.js';
import { hhmm, medirTurno, totalDaSemana, formatarMinutos, formatarTrabalho } from './tempo.js';
import { rotuloDoDia, periodoDaSemana, feriadosDoPeriodo } from './calendario.js';
import { cargaEfetivaMin } from './limites.js';

// Escritos uma vez: a tela, a folha e o texto do WhatsApp usam estes.
export const ROTULOS = { folga: 'Folga', 'sem-turno': 'Sem turno', 'nao-pode': 'Não pode' };

const faixa = (f) => `${hhmm(f.inicio)}–${hhmm(f.fim)}`;

/**
 * Modelo único da semana: tela, folha e WhatsApp leem daqui.
 * @returns {object} ver forma em SemanaMontada (periodo, dias, resumo, pessoas)
 */
export function montarSemana(entradas, turnos, semana, config = CONFIG) {
  const { loja, equipe, opcoes } = entradas;
  const gente = equipe.filter((p) => !p.foraDaEscala);
  const ids = new Set(gente.map((p) => p.id));
  const validos = turnos.filter((t) => ids.has(t.pessoaId));
  const doDia = (pessoaId, dia) => validos.filter((t) => t.pessoaId === pessoaId && t.dia === dia).sort((a, b) => a.inicio - b.inicio)[0];

  const porPessoa = new Map(gente.map((p) => [p.id, folgasDaPessoa(validos.filter((t) => t.pessoaId === p.id), p, config)]));
  const cobertura = calcularCobertura(loja, validos, config);
  const feriados = new Set(feriadosDoPeriodo(opcoes.primeiraSemana, config));

  const dias = Array.from({ length: 7 }, (_, i) => {
    const dia = 7 * semana + i, d = loja.dias[i];
    const linhas = gente.map((p) => {
      const tipo = porPessoa.get(p.id).rotulos[dia], t = tipo === 'trabalho' ? doDia(p.id, dia) : null;
      const linha = { pessoaId: p.id, nome: p.nome, funcao: p.funcao, tipo, horario: null, almoco: null, conta: null, horas: null };
      if (!t) return linha;
      linha.horario = faixa(t);
      if (t.intervalo) linha.almoco = `almoço ${faixa(t.intervalo)}`;
      const m = medirTurno(t, config);
      linha.horas = formatarTrabalho(m.setimos);
      if (m.reduzidosMin > 0) linha.conta = `${formatarMinutos(m.relogioMin)} de relógio = ${formatarTrabalho(m.setimos)} de trabalho (hora noturna)`;
      return linha;
    });
    const nomes = (quando) => (d.aberto
      ? gente.filter((p) => { const t = doDia(p.id, dia); return t && quando(t); }).map((p) => p.nome)
      : []);
    return {
      dia, ...rotuloDoDia(opcoes.primeiraSemana, dia), feriado: feriados.has(dia), linhas,
      trabalhando: gente.filter((p) => doDia(p.id, dia)).length,
      abre: nomes((t) => t.inicio === d.abre), fecha: nomes((t) => t.fim === d.fecha),
      faltas: cobertura.dias[dia].faltas,
    };
  });

  const { pedidoMin, cobertoMin, faltaMin } = cobertura.semanas[semana];
  const pessoas = gente.map((p) => {
    const r = porPessoa.get(p.id);
    const daSemana = validos.filter((t) => t.pessoaId === p.id && Math.floor(t.dia / 7) === semana);
    const trabalhoSetimos = daSemana.reduce((s, t) => s + medirTurno(t, config).setimos, 0);
    const total = totalDaSemana(daSemana, config);
    return {
      pessoaId: p.id, nome: p.nome, trabalhoSetimos, trabalho: formatarTrabalho(trabalhoSetimos),
      cargaEfetivaMin: cargaEfetivaMin(p, entradas, semana, config),
      folgas: r.folgasPorSemana[semana],
      domingosDeFolga: Array.from({ length: config.limites.semanas }, (_, s) => 7 * s + 6).filter((d) => r.conta[d]).length,
      linhaNoturna: total.reduzidosMin > 0 ? total.texto : null,
    };
  });

  return {
    periodo: periodoDaSemana(opcoes.primeiraSemana, semana), dias,
    resumo: { pedidoMin, cobertoMin, faltaMin, frase: fraseDeDecisao(faltaMin, config) }, pessoas,
  };
}
