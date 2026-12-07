// Responde pela cópia guardada; a versão nova chega por um service worker novo.
// As duas linhas abaixo são reescritas por testes/apoio/versao.mjs (npm run pronto): não mude o formato.
const VERSAO = 40;
const CACHE = 'escala5x2-v' + VERSAO;
const ARQUIVOS = ['./', 'css/base.css', 'css/impressao.css', 'css/telas.css', 'css/tema.css', 'fontes/OFL.txt', 'fontes/sora-latin.woff2', 'index.html', 'js/acesso.js', 'js/antigo.js', 'js/aparelho.js', 'js/app.js', 'js/atualizacao.js', 'js/config.js', 'js/dados/ajuste.js', 'js/dados/armazenamento.js', 'js/dados/copia.js', 'js/dados/equipe.js', 'js/dados/formato.js', 'js/dados/jornadas.js', 'js/dados/loja.js', 'js/dados/simulacao.js', 'js/dados/situacao.js', 'js/motor/apresentacao.js', 'js/motor/calendario.js', 'js/motor/cobertura.js', 'js/motor/conferencia.js', 'js/motor/fixos.js', 'js/motor/folgas.js', 'js/motor/gerador/dias.js', 'js/motor/gerador/index.js', 'js/motor/gerador/melhoria.js', 'js/motor/gerador/turnos.js', 'js/motor/gerador/valida.js', 'js/motor/jornadas.js', 'js/motor/limites.js', 'js/motor/tempo.js', 'js/motor/veredito.js', 'js/saidas/envio-imagens.js', 'js/saidas/folha-contador.js', 'js/saidas/folha.js', 'js/saidas/imagem-escala.js', 'js/saidas/impressao.js', 'js/saidas/texto-whatsapp.js', 'js/tela/acesso.js', 'js/tela/avisos.js', 'js/tela/copia.js', 'js/tela/dia-na-escala.js', 'js/tela/dom.js', 'js/tela/horario.js', 'js/tela/inicio.js', 'js/tela/mensagens.js', 'js/tela/passo-equipe.js', 'js/tela/passo-escala.js', 'js/tela/passo-jornadas.js', 'js/tela/passo-loja.js', 'js/tela/pessoa-na-escala.js', 'js/tela/rotas.js', 'js/tela/simular.js', 'js/tela/vista-escala.js', 'js/versao.js', 'manifest.webmanifest', 'marca/icone-180.png', 'marca/icone-192.png', 'marca/icone-512.png', 'marca/icone-app.svg', 'marca/logo-nome-claro.svg', 'marca/logo-nome-escuro.svg'];

self.addEventListener('install', (e) => {
  // cache: 'reload' busca cada arquivo na rede, sem a memória do navegador
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).pathname.endsWith('versao.json')) {
    // o número da versão nunca vem da cópia guardada
    e.respondWith(
      fetch(e.request, { cache: 'no-store' })
        .catch(() => new Response('{"versao":0}', { headers: { 'Content-Type': 'application/json' } }))
    );
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((guardado) => guardado || fetch(e.request)));
});
