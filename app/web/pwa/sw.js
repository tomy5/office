// The build supplies the exact list of static files and a version based on their content.
const scope = self.registration.scope
const prefix = 'vleet:' + scope + ':'
const version = prefix + __VERSION__
const assets = new Set(__FILES__.map(file => new URL(file,scope).href))
const index = new URL('index.html',scope).href

// Let the current version finish naturally, including any late PDF/Word loads.
self.addEventListener('install',event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(Array.from(assets,url => new Request(url,{cache:'reload'})))))
})
self.addEventListener('activate',event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== version)
    await Promise.all(old.map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  const key = url.href === scope ? index : url.href
  if (!assets.has(key)) return
  event.respondWith(caches.match(key,{cacheName:version,ignoreVary:true})
    .catch(() => undefined).then(hit => hit || fetch(request)))
})
