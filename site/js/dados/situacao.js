// O que se pode fazer com a escala guardada. Puro: sem DOM, sem armazenamento, e nunca muda o que recebe.
import { CONFIG } from '../config.js';
import { conferir } from '../motor/conferencia.js';
import { gerarEscala } from '../motor/gerador/index.js';
import { segundaEmCurso, segundaPadrao } from '../motor/calendario.js';
import { assinaturaDasEntradas, escalaDesatualizada } from './formato.js';
import { validarJornada } from './jornadas.js';
import { lojaTemNoturno, validarLoja } from './loja.js';

const entradasDe = ({ loja, equipe, opcoes, jornadas }) => ({ loja, equipe, opcoes, jornadas });

const erroDoAlmocoDe = (j, config) => validarJornada(j, config).some((e) => e.startsWith('almoco'));

export function situacaoDaEscala(dados, hoje, config = CONFIG) {
  const suspenso = !config.noturno && lojaTemNoturno(dados.loja, config);
  const temEscala = dados.escala !== null;
  const desatualizada = escalaDesatualizada(dados);
  // roda a cada chamada: regra que muda numa atualização vale para a escala já guardada
  const achados = temEscala ? conferir(entradasDe(dados), dados.escala.turnos, config) : [];
  const bloqueios = [achados.some((a) => a.nivel === 'erro') && 'erro', desatualizada && 'desatualizada', suspenso && 'noturno-suspenso'].filter(Boolean);
  const porQueNao = suspenso ? 'noturno-suspenso'
    : validarLoja(dados.loja, config).length > 0 ? 'loja-invalida'
      : dados.jornadas.some((j) => erroDoAlmocoDe(j, config)) ? 'almoco-fixo-invalido'
      : dados.equipe.every((p) => p.foraDaEscala) ? 'equipe-vazia' : null;
  return {
    podeGerar: porQueNao === null, porQueNao, temEscala, desatualizada,
    podeAjustar: temEscala && !desatualizada && !suspenso,
    podeRascunho: temEscala && !desatualizada && !suspenso, // sai mesmo com erro, marcado como rascunho
    temAjusteManual: temEscala && (dados.escala.ajustada === true || dados.escala.turnos.some((t) => t.manual)),
    achados, podeSair: temEscala && bloqueios.length === 0, bloqueios,
    semanaSugerida: segundaPadrao(hoje),
    primeiraSemanaNoPassado: temEscala && dados.opcoes.primeiraSemana < segundaEmCurso(hoje),
    lembrarDeSalvarCopia: temEscala && (dados.copiaSalvaEm === null || (dados.equipeAlteradaEm !== null && dados.copiaSalvaEm < dados.equipeAlteradaEm)),
  };
}

export function gerar(dados, config = CONFIG) {
  return { ...dados, escala: { entradas: assinaturaDasEntradas(dados), turnos: gerarEscala(entradasDe(dados), config) } };
}
