/* Keeps the door (a few KB) for when there is no internet. The encrypted parts are kept by shell.js. */
const N = 'murdoku-porta', F = ['./', 'shell.js', 'manifest.webmanifest', 'Bangers-Regular.ttf', 'icona-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(N).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/d/') || u.pathname.endsWith('meta.json')) return; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(N).then(c => c.put(e.request, k)) } return r }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./')))) });
