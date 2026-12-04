// A equipe: pessoa nova, limite e conferência de um cadastro. Puro: não toca o documento nem o armazenamento.
import { CONFIG } from '../config.js';
import { lojaTemNoturno } from './loja.js';

export function novaPessoa(equipe) {
  const maior = equipe.reduce((m, p) => Math.max(m, Number(p.id.slice(1)) || 0), 0);
  return {
    id: 'p' + (maior + 1), nome: '', funcao: '', carga: CONFIG.limites.tempoIntegralH, folgaPreferida: null,
    naoPode: [], naoTrabalhaNoite: false, foraDaEscala: false,
  };
}

export const podeAdicionar = (equipe, config = CONFIG) => equipe.length < config.limites.equipeMax;

export function validarPessoa(pessoa, config = CONFIG) {
  const { cargaMinH, cargaMaxH } = config.limites;
  const erros = [];
  if (pessoa.nome.trim() === '') erros.push('nome-vazio');
  if (!Number.isInteger(pessoa.carga) || pessoa.carga < cargaMinH || pessoa.carga > cargaMaxH) erros.push('carga-fora');
  return erros;
}

export const mostraCampoDaNoite = (loja, config = CONFIG) => config.noturno && lojaTemNoturno(loja, config);
