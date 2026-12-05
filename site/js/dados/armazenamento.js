// Guarda e lê os dados no objeto de armazenamento recebido (nunca num global). `rev` conta as gravações
// para uma segunda janela não escrever por cima da primeira.
import { converter, validarDados } from './formato.js';

const CHAVE = 'escala5x2:dados', LIBERADO = 'escala5x2:liberado', TELA = 'escala5x2:tela', SIMULACAO = 'escala5x2:simulacao';

function examinar(bruto) {
  if (bruto === null) return { estado: 'vazio' };
  try {
    const c = converter(JSON.parse(bruto));
    if (c.erro === 'formato-novo') return { estado: 'ilegivel', bruto, motivo: 'formato-novo' };
    const v = c.ok ? validarDados(c.dados) : c;
    if (v.ok) return { estado: 'ok', dados: v.dados };
  } catch { /* texto que não é JSON */ }
  return { estado: 'ilegivel', bruto };
}

export function criarArmazenamento(storage) {
  let visto = 0, liberadoAqui = false;
  const guardadoAgora = () => examinar(storage.getItem(CHAVE));

  function escrever(dados, conferir) {
    const atual = guardadoAgora();
    if (conferir && atual.estado === 'ilegivel') return { ok: false, motivo: 'ilegivel' };
    const base = atual.estado === 'ok' ? atual.dados.rev : 0;
    if (conferir && base !== visto) return { ok: false, motivo: 'mudou-em-outra-janela' };
    const v = validarDados({ ...dados, rev: 0 });   // o rev de quem chama não vale
    if (!v.ok) return { ok: false, motivo: 'invalido' };
    try { storage.setItem(CHAVE, JSON.stringify({ ...v.dados, rev: base + 1 })); } catch { return { ok: false, motivo: 'sem-espaco' }; }
    visto = base + 1;
    return { ok: true };
  }

  const lerObjeto = (chave) => {
    try { const x = JSON.parse(storage.getItem(chave)); return x !== null && typeof x === 'object' && !Array.isArray(x) ? x : null; } catch { return null; }
  };
  const guardar = (chave, valor) => { try { storage.setItem(chave, valor); } catch { /* aparelho recusou: segue sem guardar */ } };

  return {
    ler() {
      const r = guardadoAgora();
      visto = r.estado === 'ok' ? r.dados.rev : 0;
      return r;
    },
    gravar: (dados) => escrever(dados, true),
    substituir: (dados) => escrever(dados, false),
    apagarTudo() { visto = 0; for (const c of [CHAVE, TELA, SIMULACAO]) storage.removeItem(c); },
    liberado: () => liberadoAqui || storage.getItem(LIBERADO) === '1',
    liberar() { liberadoAqui = true; guardar(LIBERADO, '1'); },
    lerTela: () => lerObjeto(TELA),
    gravarTela: (tela) => guardar(TELA, JSON.stringify(tela)),
    lerSimulacao: () => lerObjeto(SIMULACAO),
    gravarSimulacao: (sim) => guardar(SIMULACAO, JSON.stringify(sim)),
  };
}
