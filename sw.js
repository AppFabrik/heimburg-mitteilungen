const CACHE = 'heimburg-mitteilungen-v5'
const CORE = ['/heimburg-mitteilungen/', '/heimburg-mitteilungen/manifest.webmanifest', '/heimburg-mitteilungen/icons/icon.svg', '/heimburg-mitteilungen/icons/icon-192.png', '/heimburg-mitteilungen/icons/icon-512.png']
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE))); self.skipWaiting() })
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('heimburg-mitteilungen-') && key !== CACHE).map(key => caches.delete(key))))); self.clients.claim() })
self.addEventListener('fetch', event => {
 if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return
 const url = new URL(event.request.url)
 if (event.request.mode === 'navigate') { event.respondWith(fetch(event.request).then(response => { if (response.ok) caches.open(CACHE).then(cache => cache.put('/heimburg-mitteilungen/', response.clone())); return response }).catch(() => caches.match('/heimburg-mitteilungen/'))); return }
 event.respondWith(fetch(event.request).then(response => { if (response.ok && url.pathname.startsWith('/heimburg-mitteilungen/')) caches.open(CACHE).then(cache => cache.put(event.request, response.clone())); return response }).catch(() => caches.match(event.request)))
})
