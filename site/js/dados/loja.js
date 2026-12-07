// Regras do horário da loja, sem tela. Os horários são minutos contados da 0h do dia a que pertencem.
import { CONFIG } from '../config.js';

export function opcoesDoHorario(config = CONFIG) {
  const { noiteFim, noiteInicio } = config.limites;
  return config.noturno
    ? { minimo: 0, maximo: 1440, aberta24h: true, depoisDaMeiaNoite: true }
    : { minimo: noiteFim, maximo: noiteInicio, aberta24h: false, depoisDaMeiaNoite: false };
}

const IGUAIS = (a, b) => a.aberto === b.aberto && a.abre === b.abre && a.fecha === b.fecha;

export function aplicarAtalho(loja, id, config = CONFIG) {
  const atalho = config.atalhos.find((a) => a.id === id);
  if (!atalho) throw new Error(`atalho desconhecido: ${id}`);
  const { minimo, maximo, depoisDaMeiaNoite } = opcoesDoHorario(config);
  const dias = loja.dias.map((dia, i) => {
    const copia = structuredClone(dia), h = atalho.dias[i];
    if (h === null) return { ...copia, aberto: false };
    return { ...copia, aberto: true, abre: Math.max(h[0], minimo), fecha: depoisDaMeiaNoite ? h[1] : Math.min(h[1], maximo) };
  });
  const diferem = dias.slice(1, 5).some((d) => !IGUAIS(d, dias[0]));
  return { ...structuredClone(loja), dias, horarioPorDia: diferem ? true : loja.horarioPorDia };
}

export function arredondarNaGrade(min, config = CONFIG, grade = config.limites.gradeMin) {
  const valor = Math.floor((min + grade / 2) / grade) * grade;
  return { valor, mudou: valor !== min };
}

export function erroDoAlmoco(fechaAlmoco, config = CONFIG) {
  if (fechaAlmoco === null) return null;
  const duracao = fechaAlmoco.fim - fechaAlmoco.inicio;
  if (duracao < config.limites.almocoMin) return 'almoco-curto';
  return duracao > config.limites.almocoMaxMin ? 'almoco-longo' : null;
}

export function validarLoja(loja, config = CONFIG) {
  const { minimo, maximo, depoisDaMeiaNoite } = opcoesDoHorario(config);
  if (loja.dias.every((d) => !d.aberto)) return [{ dia: null, erro: 'nenhum-dia-aberto' }];
  const erros = [];
  loja.dias.forEach((d, dia) => {
    if (!d.aberto) return;
    if (d.fecha <= d.abre) { erros.push({ dia, erro: 'fecha-antes-de-abrir' }); return; }
    if (d.abre < minimo || (!depoisDaMeiaNoite && d.fecha > maximo)) erros.push({ dia, erro: 'noturno-em-breve' });
    const seguinte = loja.dias[(dia + 1) % 7];
    if (d.fecha > 1440 && seguinte.aberto && d.fecha - 1440 > seguinte.abre) erros.push({ dia, erro: 'invade-o-dia-seguinte' });
    if (d.picos.some((p) => p.inicio >= p.fim || p.inicio < d.abre || p.fim > d.fecha)) erros.push({ dia, erro: 'pico-fora-do-horario' });
  });
  // O almoço só nos dias abertos; o mesmo nos 7 dias, um erro só, do primeiro dia aberto.
  const abertos = [...loja.dias.keys()].filter((dia) => loja.dias[dia].aberto);
  for (const dia of loja.almocoPorDia ? abertos : abertos.slice(0, 1)) {
    const almoco = erroDoAlmoco(loja.almocos[dia].fechaAlmoco, config);
    if (almoco) erros.push({ dia: loja.almocoPorDia ? dia : null, erro: almoco });
  }
  return erros;
}

export function lojaTemNoturno(loja, config = CONFIG) {
  const { noiteFim, noiteInicio } = config.limites;
  return loja.dias.some((d) => d.aberto && (d.abre < noiteFim || d.fecha > noiteInicio));
}

export const lojaVazia = (loja) => loja.dias.every((d) => !d.aberto);
