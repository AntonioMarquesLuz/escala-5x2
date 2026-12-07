// Cobertura fácil (§8.3): depois do gerador, enquanto houver, um turno novo num dia sem turno ou meia hora
// (ou 15 minutos, no turno com hora noturna) a mais numa ponta, quando isso diminui a falta. Cada movimento
// passa pelas regras de valida.js, refazendo em ordem de dia todos os turnos da pessoa. Só acrescenta; não
// mexe em outro turno.
import { CONFIG } from '../../config.js';
import { medirTurno } from '../tempo.js';
import { cargaEfetivaMin } from '../limites.js';
import { semanaPronta } from '../fixos.js';
import { novoContexto, novoEstado, limitesDoDia, turnoAceito, registrar } from './valida.js';
import { melhorTurno } from './turnos.js';

const trechosDe = (t) => (t.intervalo ? [[t.inicio, t.intervalo.inicio], [t.intervalo.fim, t.fim]] : [[t.inicio, t.fim]]);

// `turnos`: a escala do gerador, só de pessoas com foraDaEscala falso.
export function melhorar(entradas, turnos, config = CONFIG) {
  const ctx = novoContexto(entradas, config);
  const { pessoas } = ctx;
  const { gradeMin: g, descansoMin, semanas } = config.limites;
  const nDias = semanas * 7, semanaDe = (dia) => Math.floor(dia / 7);
  const setimos = (t) => medirTurno(t, config).setimos;
  const posicao = new Map(pessoas.map((p, i) => [p.id, i]));
  // Semana pronta (motor/fixos.js): os turnos ficam como estão e entram sem passar pelas regras.
  const prontas = pessoas.map((p) => Array.from({ length: semanas }, (_, s) => semanaPronta(entradas, p, s)));
  const deles = pessoas.map(() => []);   // turnos de cada pessoa, em ordem de dia
  for (const { pessoaId, dia, inicio, fim, intervalo } of turnos) deles[posicao.get(pessoaId)].push({ dia, inicio, fim, intervalo });
  for (const lista of deles) lista.sort((x, y) => x.dia - y.dia);

  const marcar = (t, delta) => {
    for (const [a, b] of trechosDe(t)) for (let m = t.dia * 1440 + a; m < t.dia * 1440 + b; m++) ctx.presenca[m] += delta;
  };
  deles.flat().forEach((t) => marcar(t, 1));
  const faltaEntre = (dia, a, b) => {
    for (let m = dia * 1440 + a; m < dia * 1440 + b; m++) if (ctx.presenca[m] < ctx.demanda[m]) return true;
    return false;
  };
  // Minutos descobertos e pessoas faltando do dia, acumulados a partir da abertura (o U e o F de melhorTurno).
  const descobertos = (dia) => {
    const dd = ctx.dias[dia], n = dd.fecha - dd.abre, U = new Int32Array(n + 1), F = new Int32Array(n + 1);
    for (let k = 0; k < n; k++) {
      const m = dia * 1440 + dd.abre + k, faltam = Math.max(0, ctx.demanda[m] - ctx.presenca[m]);
      U[k + 1] = U[k] + (faltam > 0 ? 1 : 0);
      F[k + 1] = F[k] + faltam;
    }
    return { U, F };
  };

  // Os limites do dia com os dias sem turno da lista que vêm depois dele na semana.
  const limites = (c, i, dia, dias) => {
    let livres = 0;
    for (let d = dia + 1; d < 7 * semanaDe(dia) + 7; d++) if (!dias.has(d)) livres++;
    return limitesDoDia(c, i, dia, livres, 0);
  };
  // Refaz os turnos da pessoa pelas regras do gerador até o dia `ate` (exclusive); null se algum não passa.
  const refazer = (i, lista, ate = nDias) => {
    const c = { ...ctx, estados: ctx.estados.slice() };
    c.estados[i] = novoEstado(config);
    const dias = new Set(lista.map((t) => t.dia));
    for (const t of lista) {
      if (t.dia >= ate) break;
      if (!prontas[i][semanaDe(t.dia)]) {
        const lim = limites(c, i, t.dia, dias);
        if (!lim || !turnoAceito(c, i, t.dia, t, lim)) return null;
      }
      registrar(c, i, t.dia, t, setimos(t));
    }
    return c;
  };
  const aplicar = (i, lista, sai, entra) => {
    if (sai) marcar(sai, -1);
    marcar(entra, 1);
    deles[i] = lista;
  };

  const tentarPonta = (i, k) => {
    const lista = deles[i], t = lista[k];
    // Depois da meia hora, 15 minutos: só no dia com hora noturna, e turnoAceito confere o resto da regra (§7.4).
    const passos = config.noturno && ctx.dias[t.dia].temNoite ? [g, config.limites.gradeNoiteMin] : [g];
    for (const novo of passos.flatMap((x) => [{ ...t, inicio: t.inicio - x }, { ...t, fim: t.fim + x }])) {
      const [a, b] = novo.inicio < t.inicio ? [novo.inicio, t.inicio] : [t.fim, novo.fim];
      if (!faltaEntre(t.dia, a, b)) continue;
      const outra = lista.map((x) => (x === t ? novo : x));
      if (refazer(i, outra)) { aplicar(i, outra, t, novo); return true; }
    }
    return false;
  };

  const tentarNovo = (i, dia) => {
    const dd = ctx.dias[dia], pessoa = pessoas[i], semana = semanaDe(dia), lista = deles[i];
    if (!dd.aberto || pessoa.naoPode.includes(dia % 7)) return false;
    const carga7 = cargaEfetivaMin(pessoa, ctx, semana, config) * 7;
    const daSemana = lista.filter((t) => semanaDe(t.dia) === semana);
    if (carga7 - daSemana.reduce((s, t) => s + setimos(t), 0) < dd.minTrabMin * 7) return false;
    const { U, F } = descobertos(dia);
    if (U[U.length - 1] === 0) return false;

    const antes = lista.filter((t) => t.dia < dia), depois = lista.filter((t) => t.dia > dia);
    const c = refazer(i, antes);
    let lim = c && limites(c, i, dia, new Set([...lista.map((t) => t.dia), dia]));
    if (!lim) return false;
    // A carga já usada pelos turnos seguintes da semana e as 11h antes do próximo turno.
    const proximo = depois[0];
    lim = {
      ...lim,
      maxTrab7: Math.min(lim.maxTrab7, carga7 - daSemana.reduce((s, t) => s + setimos(t), 0)),
      fimMax: proximo ? Math.min(lim.fimMax, (proximo.dia - dia) * 1440 + proximo.inicio - descansoMin) : lim.fimMax,
    };
    while (lim.maxTrab7 >= lim.minTrabMin * 7 && lim.inicioMin + lim.minTrabMin <= lim.fimMax) {
      const e = melhorTurno(c, i, dia, lim, U, F);
      if (!e || e.ganho <= 0) return false;
      const turno = { dia, inicio: e.inicio, fim: e.fim, intervalo: e.ls < 0 ? null : { inicio: e.ls, fim: e.le } };
      const outra = [...antes, turno, ...depois];
      if (turnoAceito(c, i, dia, turno, lim) && refazer(i, outra)) { aplicar(i, outra, null, turno); return true; }
      lim = { ...lim, fimMax: e.fim - g };   // um turno seguinte o recusou: tenta terminar mais cedo
    }
    return false;
  };

  // Pessoas e dias em ordem fixa; aplica o primeiro movimento que diminui a falta e recomeça.
  for (let mudou = true; mudou;) {
    mudou = false;
    busca: for (let i = 0; i < pessoas.length; i++) {
      for (let dia = 0; dia < nDias; dia++) {
        if (prontas[i][semanaDe(dia)]) continue;
        const k = deles[i].findIndex((t) => t.dia === dia);
        if (k >= 0 ? tentarPonta(i, k) : tentarNovo(i, dia)) { mudou = true; break busca; }
      }
    }
  }
  return deles.flatMap((lista, i) => lista.map((t) => ({ i, ...t })))
    .sort((x, y) => x.dia - y.dia || x.i - y.i)
    .map(({ i, dia, inicio, fim, intervalo }) => ({ pessoaId: pessoas[i].id, dia, inicio, fim, intervalo, manual: false }));
}
