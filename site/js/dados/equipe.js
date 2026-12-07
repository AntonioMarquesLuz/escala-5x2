// A equipe: pessoa nova, limite e conferência de um cadastro. Puro: não toca o documento nem o armazenamento.
import { CONFIG } from '../config.js';
import { lojaTemNoturno } from './loja.js';

export function novaPessoa(equipe, jornadas) {
  const maior = equipe.reduce((m, p) => Math.max(m, Number(p.id.slice(1)) || 0), 0);
  return {
    id: 'p' + (maior + 1), nome: '', funcao: '', jornadas: [{ desde: null, jornadaId: jornadas[0].id, rodizio: 0 }], folgaPreferida: null,
    naoPode: [], naoTrabalhaNoite: false, foraDaEscala: false,
  };
}

// Tira a pessoa e os turnos dela. Zera a assinatura: o id da última pessoa é reaproveitado por quem entrar depois
// e, sem isto, a escala antiga pareceria em dia.
export function removerPessoa(d, id) {
  d.equipe = d.equipe.filter((x) => x.id !== id);
  if (d.escala !== null) { d.escala.turnos = d.escala.turnos.filter((t) => t.pessoaId !== id); d.escala.entradas = ''; }
}

export const podeAdicionar = (equipe, config = CONFIG) => equipe.length < config.limites.equipeMax;

export function validarPessoa(pessoa, config = CONFIG) {
  return pessoa.nome.trim() === '' ? ['nome-vazio'] : [];
}

export const mostraCampoDaNoite = (loja, config = CONFIG) => config.noturno && lojaTemNoturno(loja, config);
