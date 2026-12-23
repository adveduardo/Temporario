// Rede primeiro (para receber atualizações); sem internet, usa a cópia guardada.
const CACHE = 'cartoes-revisao-v1';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'dados/cartoes.json', 'manifest.webmanifest', 'icone.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia))); }
    return r;
  }).catch(() => caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }))));
});
