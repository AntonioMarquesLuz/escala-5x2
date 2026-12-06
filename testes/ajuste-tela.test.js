import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COM_NOTURNO, dadosComEscala } from './apoio/fixtures.js';
import { instalarDom } from './apoio/dom-minimo.js';
import { abrirAjuste } from '../site/js/tela/ajuste.js';
import { situacaoDaEscala } from '../site/js/dados/situacao.js';
import { textoDoErro } from '../site/js/tela/mensagens.js';

// Abre o diálogo real do dia 0 de p1, preenche como o iPhone (só `change`) e toca em Salvar.
function ajustar(passos) {
  const desinstalar = instalarDom();
  try {
    const hoje = new Date('2026-12-10T12:00');
    const ctx = { dados: dadosComEscala(), config: COM_NOTURNO, hoje: () => hoje, avisar() {},
      mudar(fn) { const c = structuredClone(ctx.dados); fn(c); ctx.dados = c; return true; } };
    const antes = ctx.dados;
    abrirAjuste(ctx, 'p1', 0);
    const doc = document;
    const $ = (id) => doc.getElementById(id);
    for (const [id, v] of passos) {
      const no = $(id);
      if (no.getAttribute('type') === 'checkbox') no.checked = v; else no.value = v;
      no.dispatch('change'); no.dispatch('blur');
    }
    $('ajuste-salvar').dispatch('click');
    return { ctx, antes, $ };
  } finally { desinstalar(); }
}
const turnoDoDia = (ctx) => ctx.dados.escala.turnos.find((t) => t.pessoaId === 'p1' && t.dia === 0);

test('08:00–14:00 com almoço 12:00–13:00 é salvo e a conferência acusa o turno curto', () => {
  const { ctx } = ajustar([['ajuste-entrada', '08:00'], ['ajuste-saida', '14:00'], ['ajuste-almoco', true],
    ['ajuste-almoco-inicio', '12:00'], ['ajuste-almoco-fim', '13:00']]);
  const t = turnoDoDia(ctx);
  assert.deepEqual([t.inicio, t.fim, t.intervalo], [480, 840, { inicio: 720, fim: 780 }]);
  const { achados } = situacaoDaEscala(ctx.dados, new Date('2026-12-10T12:00'), COM_NOTURNO);
  assert.ok(achados.some((a) => a.nivel === 'erro' && a.regra === 'intervalo-obrigatorio' && a.pessoaId === 'p1' && a.dia === 0 && a.dados.motivo === 'jornada-curta'));
});

test('almoço que termina na saída é recusado e a mensagem vai para a vista', () => {
  const { ctx, antes, $ } = ajustar([['ajuste-entrada', '08:00'], ['ajuste-saida', '14:00'], ['ajuste-almoco', true],
    ['ajuste-almoco-inicio', '13:30'], ['ajuste-almoco-fim', '14:30']]);
  assert.equal(ctx.dados, antes, 'nada foi salvo');
  const msg = $('ajuste-msg');
  assert.equal(msg.textContent, textoDoErro('intervalo-fora-do-turno', COM_NOTURNO));
  assert.equal(msg.rolagens.length, 1, 'a mensagem foi rolada para a vista');
  assert.deepEqual(msg.rolagens[0], { block: 'center' });
  const campo = $('ajuste-almoco-inicio');
  assert.ok(campo.hasAttribute('aria-invalid'));
  assert.deepEqual(campo.focos.at(-1), { preventScroll: true });
});
