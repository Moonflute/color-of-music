const VERSION = "3f798dc66a1c8141"
const FILES = ["./assets/index-CRirKjq5.css","./assets/index-EtO_dhbJ.js","./assets/manrope-cyrillic-wght-normal-CxyjsQmI.woff2","./assets/manrope-extra-wght-normal-3zZWPSWo.woff2","./assets/manrope-greek-wght-normal-v5EedjdI.woff2","./assets/manrope-latin-ext-wght-normal-pZew50i2.woff2","./assets/manrope-latin-wght-normal-DJf-PKTH.woff2","./assets/manrope-vietnamese-wght-normal-DbIfQeFN.woff2","./assets/mark-DIL8HU_a.svg","./icons/chroma-180.png","./icons/chroma-192.png","./icons/chroma-512.png","./icons/chroma.svg","./index.html","./manifest.webmanifest"]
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
