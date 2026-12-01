// MacGyver by Správcovia – Service Worker (PWA)
// Bezpečnostná zásada: API, prihlasovanie ani autentifikovaný HTML obsah zákaziek sa v Cache Storage nikdy neukladajú.
// Cachujú sa výhradne verejné statické súbory (/_next/static, ikony, brand, manifest) a náhradná offline obrazovka.

const CACHE_NAZOV = 'macgyver-pwa-v1'
const OFFLINE_URL = '/offline'
const STATICKA_PREDCACHE = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
]

self.addEventListener('install', (udalost) => {
  udalost.waitUntil(
    caches
      .open(CACHE_NAZOV)
      .then((cache) => cache.addAll(STATICKA_PREDCACHE))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (udalost) => {
  udalost.waitUntil(
    caches
      .keys()
      .then((kluce) =>
        Promise.all(
          kluce
            .filter((k) => k.startsWith('macgyver-pwa-') && k !== CACHE_NAZOV)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (udalost) => {
  if (udalost.data && udalost.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

function jeVerejnyStatickySubor(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/brand/') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/icon.svg' ||
    pathname === '/apple-icon.png'
  )
}

self.addEventListener('fetch', (udalost) => {
  const { request } = udalost
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Nikdy necachovať API, autentifikáciu ani RSC / Server Actions požiadavky
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/prihlasenie') ||
    request.headers.has('RSC') ||
    request.headers.has('Next-Action')
  ) {
    return
  }

  // Statické nemenné zdroje: cache-first s doplnením zo siete
  if (jeVerejnyStatickySubor(url.pathname)) {
    udalost.respondWith(
      caches.match(request).then((ulozene) => {
        if (ulozene) return ulozene
        return fetch(request).then((odpoved) => {
          if (odpoved && odpoved.ok && odpoved.type === 'basic') {
            const kopia = odpoved.clone()
            void caches.open(CACHE_NAZOV).then((cache) => cache.put(request, kopia))
          }
          return odpoved
        })
      }),
    )
    return
  }

  // Navigácia stránok: vždy najprv sieť (čerstvé dáta), pri výpadku siete náhradná /offline obrazovka
  if (request.mode === 'navigate') {
    udalost.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match(OFFLINE_URL)
        if (offline) return offline
        return new Response('Bez internetového pripojenia.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      }),
    )
  }
})
