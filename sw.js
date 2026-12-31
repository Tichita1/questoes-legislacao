// Cópia local primeiro, para abrir rápido e sem internet.
// Toda mudança em app/ exige subir o número do CACHE: é ele que faz os aparelhos baixarem a versão nova.
const CACHE = 'questoes-v19';
const BASE = ['./', 'index.html', 'estilo.css', 'fontes/hanken-grotesk.woff2', 'manifest.webmanifest', 'icone.svg', 'icone-180.png', 'js/nucleo.js', 'js/telas.js', 'js/comentarios.js', 'js/config.js', 'js/conta.js', 'dados/catalogo.json'];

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
    return (await cache.match(e.request, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
