// Existing installations of the previous Pages release may still use its cached shell.
// Let the network serve current navigations. Preserve all local player data.
const gameRoot = new URL(self.registration.scope)
const home = new URL("index.html", gameRoot)
const cacheName = "strike:app:" + gameRoot.pathname + "|V22-network"
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()))
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()))
self.addEventListener("fetch", event => {
  const request = event.request
  if (request.method !== "GET" || request.mode !== "navigate" || request.headers.has("Range")) return
  const url = new URL(request.url)
  if (url.origin !== gameRoot.origin || ![gameRoot.pathname, home.pathname].includes(url.pathname)) return
  let save
  const result = fetch(request, {cache:"no-cache"}).then(response => {
    if (response.status === 200 && !response.redirected &&
        (response.headers.get("content-type") || "").includes("text/html")) {
      const copy = response.clone()
      save = caches.open(cacheName).then(cache => cache.put(home.href, copy)).catch(() => {})
    }
    return response
  }).catch(async () => {
    const cache = await caches.open(cacheName)
    return (await cache.match(home.href)) || Response.error()
  })
  event.respondWith(result)
  event.waitUntil(result.then(() => save).catch(() => {}))
})
