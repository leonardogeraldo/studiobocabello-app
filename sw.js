/* Studio Bocabello — service worker (PWA)
   Cache versionado: troque o sufixo (v1 -> v2...) a cada publicação
   para limpar os caches antigos no activate. */
const CACHE_NAME = 'bocabello-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icone-selo-180.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(CORE_ASSETS.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isHTMLRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/html')) return true;
  return url.pathname.endsWith('/') || url.pathname.endsWith('.html');
}

function isManifestOrIcon(url) {
  return url.pathname.endsWith('/manifest.webmanifest') ||
    url.pathname.endsWith('/icon.svg') ||
    url.pathname.endsWith('/icone-selo-180.png');
}

// Stale-while-revalidate: serve o cache na hora e atualiza em segundo plano.
function staleWhileRevalidate(event) {
  const request = event.request;
  return caches.open(CACHE_NAME).then(cache =>
    cache.match(request).then(cached => {
      const network = fetch(request)
        .then(response => {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => cached || cache.match('./index.html'));
      event.waitUntil(network.catch(() => {}));
      return cached || network;
    })
  );
}

// Cache-first: manifest e ícone mudam pouco; rede só se não houver cache.
function cacheFirst(event) {
  const request = event.request;
  return caches.match(request).then(cached => {
    if (cached) return cached;
    return fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    });
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Outros domínios (CDN, fontes, fotos do Wikimedia): deixa passar sem interceptar.
  if (url.origin !== self.location.origin) return;

  if (isHTMLRequest(request, url)) {
    event.respondWith(staleWhileRevalidate(event));
    return;
  }

  if (isManifestOrIcon(url)) {
    event.respondWith(cacheFirst(event));
    return;
  }

  // Demais arquivos do próprio domínio: cache-first com atualização pela rede.
  event.respondWith(cacheFirst(event));
});
