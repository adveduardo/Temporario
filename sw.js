// Rede primeiro (para receber atualizações); sem internet, usa a cópia guardada.
const CACHE = 'cartoes-revisao-v2';
const ARQUIVOS = ['./', 'index.html', 'estilo.css?v=2', 'app.js?v=2', 'dados/cartoes.json', 'manifest.webmanifest', 'icone.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith('cartoes-revisao-') && n !== CACHE).map((n) => caches.delete(n))))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia))); }
    return r;
  }).catch(() => caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }))));
});
