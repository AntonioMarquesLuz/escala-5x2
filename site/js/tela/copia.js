// Cópia em arquivo: salvar, abrir e apagar tudo. Só aqui a tela mexe em arquivo do aparelho.
import { abrirCopia, importarCopia, montarCopia, nomeDoArquivo } from '../dados/copia.js';
import { isoDe } from '../motor/calendario.js';
import { limparAvisos } from './avisos.js';
import { confirmar, el } from './dom.js';

const RECUSAS = {
  'grande-demais': 'arquivo grande demais (mais de 1 MB)',
  invalido: 'este arquivo não é uma cópia do Gerador de Escalas',
  'formato-novo': 'esta cópia foi feita numa versão mais nova; atualize a ferramenta e tente de novo',
  'sem-espaco': 'este aparelho não deixou guardar a cópia; nada foi alterado',
};
export const textoDaRecusa = (erro) => RECUSAS[erro] ?? RECUSAS.invalido;

// Mecanismo provado em iPhone real: o endereço só é liberado 4 s depois do toque, nunca antes.
function baixar(texto, tipo, nome) {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = el('a', { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function salvarCopia(ctx) {
  const agora = ctx.hoje();
  // o texto sai antes de `mudar`: quando ela recusa (dado ilegível, outra janela) já recarregou, e o arquivo sairia do que foi recarregado
  const texto = montarCopia({ ...ctx.dados, copiaSalvaEm: agora.toISOString() }, agora);
  const nome = nomeDoArquivo(ctx.dados.loja.nome, agora);
  const marcou = ctx.mudar((d) => { d.copiaSalvaEm = agora.toISOString(); });
  // com o armazenamento quebrado a cópia é a única saída: baixa mesmo sem a marca (o aviso do erro de gravação fica na tela)
  baixar(texto, 'application/json', nome);
  if (marcou) ctx.avisar('cópia salva no arquivo ' + nome, 'sucesso');
}

export function baixarConteudo(ctx) {
  baixar(ctx.ilegivel, 'text/plain', 'escala-5x2-conteudo-' + isoDe(ctx.hoje()) + '.txt');
}

async function abrirArquivo(ctx, file) {
  limparAvisos(); // o aviso de um arquivo anterior não vale para este
  if (file.size > ctx.config.limites.copiaMaxBytes) return ctx.avisar(textoDaRecusa('grande-demais'), 'erro');
  let texto;
  try { texto = await file.text(); } catch { return ctx.avisar(textoDaRecusa('invalido'), 'erro'); }
  const lida = abrirCopia(texto, file.size, ctx.config);
  if (!lida.ok) return ctx.avisar(textoDaRecusa(lida.erro), 'erro');
  const temEquipe = ctx.dados.equipe.length > 0;
  if (temEquipe || ctx.ilegivel !== null) {
    const ok = await confirmar({
      titulo: 'Substituir os dados deste aparelho?',
      texto: temEquipe
        ? 'Este aparelho já tem uma equipe guardada. Abrir a cópia substitui a loja, a equipe e a escala daqui.'
        : 'O conteúdo guardado neste aparelho, que não pôde ser lido, será substituído pela cópia. Para guardá-lo, cancele e baixe o conteúdo antes.',
      acao: 'Substituir', destrutiva: true,
    });
    if (!ok) return;
  }
  const r = importarCopia(ctx.armazenamento, texto, file.size, ctx.config);
  if (!r.ok) return ctx.avisar(textoDaRecusa(r.erro), 'erro');
  ctx.recarregar();
  ctx.ir(ctx.dados.escala ? '#/escala' : '#/loja');
  ctx.avisar('cópia aberta', 'sucesso');
}

export function pedirCopia(ctx) {
  document.getElementById('arquivo-da-copia')?.remove();
  const input = el('input', {
    id: 'arquivo-da-copia', type: 'file', accept: '.json,application/json', hidden: true,
    change: () => { const file = input.files[0]; input.remove(); if (file) abrirArquivo(ctx, file); },
  });
  document.body.append(input);
  input.click(); // no mesmo toque da pessoa: o iPhone recusa o seletor depois de uma espera
}

// Com o conteúdo ilegível não há cópia a salvar: o que se guarda é o conteúdo, pelo botão "Baixar o conteúdo".
export const textoDeApagarTudo = (ilegivel) =>
  `Apaga a loja, a equipe, a escala, as opções e o que foi digitado na simulação, só neste aparelho. Não dá para desfazer. ${ilegivel === null ? 'Para guardar, salve uma cópia antes.' : 'Para guardar, baixe o conteúdo antes.'}`;

export async function apagarTudo(ctx) {
  const ok = await confirmar({
    titulo: 'Apagar tudo?',
    texto: textoDeApagarTudo(ctx.ilegivel),
    acao: 'Apagar tudo', destrutiva: true,
  });
  if (!ok) return;
  try { ctx.armazenamento.apagarTudo(); } catch { return ctx.avisar('este aparelho não deixou apagar; tente de novo', 'erro'); }
  ctx.tela.semana = 0; ctx.tela.dia = 0; ctx.simulacao = null;
  ctx.recarregar();
  ctx.ir('#/');
  ctx.avisar('tudo apagado neste aparelho', 'sucesso');
}
