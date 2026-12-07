// A simulação rápida: o que a pessoa digitou e o que o gerador faz com isso. Sem tela.
import { CONFIG } from '../config.js';
import { segundaPadrao } from '../motor/calendario.js';
import { gerarEscala } from '../motor/gerador/index.js';
import { calcularCobertura } from '../motor/cobertura.js';
import { fraseDeDecisao } from '../motor/veredito.js';
import { almocosIguais, dadosVazios, validarDados } from './formato.js';
import { jornadaPadrao } from './jornadas.js';
import { lojaVazia, validarLoja } from './loja.js';

/** @typedef {{ dias: object[], horarioPorDia: boolean, fechaAlmoco: {inicio: number, fim: number} | null, pessoas: number, equipe: number }} Simulacao */

export const simulacaoVazia = () => ({ dias: dadosVazios().loja.dias, horarioPorDia: false, fechaAlmoco: null, pessoas: 1, equipe: 1 });

const lojaDaSimulacao = (sim, config) => ({
  nome: '',
  dias: sim.dias.map((d) => ({ ...structuredClone(d), pessoas: sim.pessoas, picos: [] })),
  horarioPorDia: sim.horarioPorDia, almocoPorDia: false, almocos: almocosIguais(sim.fechaAlmoco, config.limites.almocoMin), inicioDoCiclo: null,
});

export function validarSimulacao(sim, config = CONFIG) {
  const erros = validarLoja(lojaDaSimulacao(sim, config), config).map((e) => e.erro);
  if (sim.equipe > config.limites.equipeMax) erros.push('equipe-acima-do-limite');
  return erros;
}

export function entradasDaSimulacao(sim, hoje, config = CONFIG) {
  const equipe = Array.from({ length: sim.equipe }, (_, i) => ({
    id: `p${i + 1}`, nome: `Pessoa ${i + 1}`, funcao: '', jornadas: [{ desde: null, jornadaId: 'j1', rodizio: 0 }],
    folgaPreferida: null, naoPode: [], naoTrabalhaNoite: false, foraDaEscala: false,
  }));
  return {
    loja: lojaDaSimulacao(sim, config), equipe,
    opcoes: { primeiraSemana: segundaPadrao(hoje), domingoComercio: true, convencao: false },
    jornadas: [jornadaPadrao(config)],   // a simulação usa a jornada padrão
  };
}

// Não valida: quem chama só chega aqui com validarSimulacao vazio.
export function simular(sim, hoje, config = CONFIG) {
  const entradas = entradasDaSimulacao(sim, hoje, config);
  const turnos = gerarEscala(entradas, config);
  const { semanas } = calcularCobertura(entradas.loja, turnos, config);
  // Minutos inteiros e a falta pela diferença: a frase e a conta da tela mostram o mesmo número (a média pode dar 7,5)
  const porSemana = (campo) => Math.round(semanas.reduce((x, s) => x + s[campo], 0) / config.limites.semanas);
  const pedidoMinPorSemana = porSemana('pedidoMin'), cobertoMinPorSemana = porSemana('cobertoMin');
  const faltaMinPorSemana = pedidoMinPorSemana - cobertoMinPorSemana;
  return { entradas, turnos, faltaMinPorSemana, pedidoMinPorSemana, cobertoMinPorSemana, frase: fraseDeDecisao(faltaMinPorSemana, config) };
}

export function levarParaALoja(dados, sim, config = CONFIG) {
  const novo = structuredClone(dados);
  const daSimulacao = lojaDaSimulacao(sim, config);
  if (!lojaVazia(novo.loja) || validarLoja(daSimulacao, config).length > 0) return novo;
  Object.assign(novo.loja, { dias: daSimulacao.dias, horarioPorDia: daSimulacao.horarioPorDia });
  // o fechamento da simulação nos 7 dias; o revezamento de cada dia fica
  novo.loja.almocos = novo.loja.almocos.map((a, i) => ({ ...a, fechaAlmoco: daSimulacao.almocos[i].fechaAlmoco }));
  return novo;
}

const inteiroDe = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;

/** O que `lerSimulacao()` devolveu, de qualquer forma, vira uma Simulacao; qualquer defeito dá a vazia. */
export function simulacaoDe(bruto, config = CONFIG) {
  try {
    if (!inteiroDe(bruto.pessoas, 1, config.limites.equipeMax) || !inteiroDe(bruto.equipe, 1, Infinity)) return simulacaoVazia();
    if (!Array.isArray(bruto.dias) || bruto.dias.length !== 7) return simulacaoVazia();
    const loja = {
      ...dadosVazios().loja,
      dias: bruto.dias.map((d) => ({ aberto: d.aberto, abre: d.abre, fecha: d.fecha, pessoas: 1, picos: [] })),
      horarioPorDia: bruto.horarioPorDia, almocos: almocosIguais(bruto.fechaAlmoco, 60),
    };
    const v = validarDados({ ...dadosVazios(), loja }, config);
    if (!v.ok) return simulacaoVazia();
    const { dias, horarioPorDia } = v.dados.loja;
    return { dias, horarioPorDia, fechaAlmoco: v.dados.loja.almocos[0].fechaAlmoco, pessoas: bruto.pessoas, equipe: bruto.equipe };
  } catch {
    return simulacaoVazia();
  }
}
