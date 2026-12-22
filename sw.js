// Rede primeiro (para receber atualizações); sem internet, usa a cópia guardada.
const CACHE = 'mil-palavras-v1';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'vendor/ts-fsrs.mjs', 'dados/inicial.json', 'manifest.webmanifest', 'icone.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
