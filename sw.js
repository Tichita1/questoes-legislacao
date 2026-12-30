// Rede primeiro, para receber questões corrigidas; cópia local quando não há internet.
const CACHE = 'questoes-v8';
const BASE = ['./', 'index.html', 'estilo.css', 'manifest.webmanifest', 'icone.svg', 'icone-180.png', 'js/nucleo.js', 'js/telas.js', 'js/comentarios.js', 'js/config.js', 'dados/catalogo.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const { leis } = await (await fetch('dados/catalogo.json', { cache: 'reload' })).json();
    await cache.addAll([...BASE, ...leis.map((l) => l.arquivo)].map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const nome of await caches.keys()) if (nome.startsWith('questoes-') && nome !== CACHE) await caches.delete(nome);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const resposta = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
      if (resposta.ok) await cache.put(e.request, resposta.clone());
      return resposta;
    } catch (erro) {
      const salva = await cache.match(e.request, { ignoreSearch: true });
      if (salva) return salva;
      throw erro;
    }
  })());
});
