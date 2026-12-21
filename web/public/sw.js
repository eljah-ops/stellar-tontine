/* Service worker minimal : l'écran d'accueil s'ouvre même sans réseau.
   - Pages et manifeste : réseau d'abord (jamais de shell périmé), cache seulement en secours hors ligne.
   - Fichiers /assets/ (nom contenant un hash) : cache d'abord.
   - Les appels au contrat (RPC / Horizon) sont d'une autre origine : jamais mis en cache.
   Chemins relatifs à la portée du service worker : fonctionne à la racine ou dans un sous-dossier. */
const CACHE = 'cercle-v2'
const scope = self.registration.scope
const SHELL = ['./', 'favicon.svg', 'icon-192.png', 'manifest.webmanifest'].map((p) => new URL(p, scope).href)

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  const store = (r) => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req.mode === 'navigate' ? scope : req, c)) }
    return r
  }
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(store)))
    return
  }
  e.respondWith(fetch(req).then(store).catch(() => caches.match(req.mode === 'navigate' ? scope : req)))
})
