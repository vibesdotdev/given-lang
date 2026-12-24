// Keeps the app itself in the browser, so that it opens without a connection. It is part of what "npm run build" makes, and says which files that is.
// An app that keeps its things in the browser needs nothing else from anywhere, so all of it goes on working.
// A new version is fetched when someone opens the app with a connection, and is what they get the next time.

const VERSION = '«version»'
const FILES = ['«files»']

addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(VERSION)).addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))) // all of them, or this version isn't there yet
  await skipWaiting()
})()))
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const old of await caches.keys()) if (old.startsWith('given ') && old !== VERSION) await caches.delete(old)
  await clients.claim()
})()))
/** What is kept of this version, or nothing. The first page is kept as the folder it is in. */
const kept = async (what) => (await caches.open(VERSION)).match(what)
/** Each address of the app is the same page, which knows what is there. But another address can also be something else that is on this site, so that is asked first. */
async function page(request) {
  const app = registration.scope
  if (request.url.split(/[?#]/)[0] === app) return (await kept(app)) ?? fetch(request)
  try {
    const there = await fetch(request.url, { signal: AbortSignal.timeout(3000) })
    if (there.ok && !there.redirected) return there
  } catch {} // there is no connection, or none to speak of
  return (await kept(app)) ?? fetch(request)
}
addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(registration.scope)) return
  e.respondWith(request.mode === 'navigate' ? page(request) : kept(request).then((x) => x ?? fetch(request)))
})
