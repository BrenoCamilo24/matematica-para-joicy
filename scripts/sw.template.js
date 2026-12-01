/* Gerado após o build. O escopo diferencia projetos no mesmo domínio do GitHub Pages. */
const prefix = 'joicy-app:' + self.registration.scope + ':'
const current = prefix + '__BUILD_ID__'
const urls = __ASSET_LIST__.map(name => new URL(name, self.registration.scope).href)
const staticURLs = new Set(urls)
const indexURL = new URL('index.html', self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(current)
    try {
      // Grupos pequenos evitam saturar o Safari durante a preparação do PDF.js.
      for (let i = 0; i < urls.length; i += 12) {
        await cache.addAll(urls.slice(i, i + 12).map(url => new Request(url, { cache: 'reload' })))
      }
    } catch (error) {
      await caches.delete(current)
      throw error
    }
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Uma geração anterior mantém os módulos de abas antigas durante a transição.
    const previous = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== current)
    await Promise.all(previous.slice(0, -1).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'APLICAR_ATUALIZACAO') event.waitUntil(self.skipWaiting())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return
  // Documentos remotos e arquivos pessoais não entram neste cache.
  const shell = request.mode === 'navigate' && (url.pathname === new URL(indexURL).pathname || url.pathname === new URL(self.registration.scope).pathname)
  if (shell || staticURLs.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(current)
      return await cache.match(shell ? indexURL : url.href) || fetch(request)
    })())
  } else if (url.href.startsWith(new URL('assets/', self.registration.scope).href)) {
    event.respondWith((async () => {
      const previous = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== current)
      for (const key of previous.reverse()) {
        const response = await (await caches.open(key)).match(request)
        if (response) return response
      }
      return fetch(request)
    })())
  }
})
