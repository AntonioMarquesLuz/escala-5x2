// Regras do horário da loja, sem tela. Os horários são minutos contados da 0h do dia a que pertencem.
import { CONFIG } from '../config.js';
import { CURTOS } from '../motor/calendario.js';
import { hhmm } from '../motor/tempo.js';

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

const REVEZAMENTO = { 60: '1 hora', 90: '1 hora e 30 minutos', 120: '2 horas' };
const horasDoDia = (d) => (d.abre === 0 && d.fecha === 1440 ? '24 horas' : `${hhmm(d.abre)}–${hhmm(d.fecha % 1440)}`);
const almocoDoDia = (loja, i) => loja.almocos?.[i] ?? { fechaAlmoco: null, almocoRevezamento: 120 };
const chaveDoAlmoco = (a) => JSON.stringify([a.fechaAlmoco, a.fechaAlmoco ? null : a.almocoRevezamento]);

// Texto de uma linha com o horário da loja, para a tela Jornadas; dias seguidos iguais viram um grupo.
export function textoDoHorarioDaLoja(loja) {
  const abertos = loja.dias.map((d, i) => i).filter((i) => loja.dias[i].aberto);
  const diferem = new Set(abertos.map((i) => chaveDoAlmoco(almocoDoDia(loja, i)))).size > 1;
  const chave = (i) => {
    const d = loja.dias[i];
    return d.aberto ? `${d.abre}|${d.fecha}${diferem ? `|${chaveDoAlmoco(almocoDoDia(loja, i))}` : ''}` : 'fechada';
  };
  const grupos = [];
  loja.dias.forEach((_, i) => {
    const ultimo = grupos.at(-1);
    if (ultimo && chave(ultimo.dias[0]) === chave(i)) ultimo.dias.push(i); else grupos.push({ dias: [i] });
  });
  const rotulo = (dias) => {
    const [a, b] = [CURTOS[dias[0]], CURTOS[dias.at(-1)]].map((r) => r.toLowerCase());
    return dias.length === 1 ? a : dias.length === 2 ? `${a} e ${b}` : `${a} a ${b}`;
  };
  const almoco = (a, curto) => (a.fechaAlmoco
    ? (curto ? `almoço: a loja fecha ${hhmm(a.fechaAlmoco.inicio)}–${hhmm(a.fechaAlmoco.fim)}` : `almoço ${hhmm(a.fechaAlmoco.inicio)}–${hhmm(a.fechaAlmoco.fim)} (loja fecha)`)
    : (curto ? `almoço em revezamento de ${REVEZAMENTO[a.almocoRevezamento]}` : `revezamento de ${REVEZAMENTO[a.almocoRevezamento]}`));
  const partes = grupos.map(({ dias }) => {
    const d = loja.dias[dias[0]];
    if (!d.aberto) return `${rotulo(dias)} fechada`;
    return `${rotulo(dias)} ${horasDoDia(d)}${diferem ? `, ${almoco(almocoDoDia(loja, dias[0]), false)}` : ''}`;
  });
  const fim = !diferem && abertos.length ? `; ${almoco(almocoDoDia(loja, abertos[0]), true)}` : '';
  return `Horário da loja: ${partes.join(' · ')}${fim}`;
}

export function textoDoDiaDaLoja(loja, i) {
  const d = loja.dias[i];
  return d.aberto ? `loja: ${horasDoDia(d)}` : 'loja fechada';
}
