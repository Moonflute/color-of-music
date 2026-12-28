// VERSION and FILES come from the production build. Keep other Pages projects' caches intact.
const scope = self.registration.scope
const prefix = 'chroma:' + scope + ':'
const name = prefix + VERSION
const urls = new Set(FILES.map(file => new URL(file, scope).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })))
  ))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.hash = ''
  if (url.href === scope) url.pathname += 'index.html'
  if (!urls.has(url.href)) return
  event.respondWith(caches.open(name).then(async cache =>
    (await cache.match(url.href)) || fetch(event.request)
  ))
})
