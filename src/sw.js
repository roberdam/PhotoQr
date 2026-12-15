const prefix = 'photoqr-' + self.registration.scope + '-'
const cacheName = prefix + '__REV__'
const urls = __FILES__.map(path => new URL(path, self.registration.scope).href)
const home = new URL('./index.html', self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(urls.map(url => new Request(url, { cache: 'reload' })))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const {request} = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  url.hash = ''
  const key = url.href === self.registration.scope ? home : url.href
  if (!urls.includes(key)) return
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(key) || fetch(request)))
})
