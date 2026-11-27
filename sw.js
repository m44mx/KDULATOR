const CACHE = 'kdulator-v2';
const APP_FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Inter:wght@500;600;700;800&display=swap';

async function cacheFonts(cache) {
    const res = await fetch(FONT_CSS);
    if (!res.ok) return;
    const css = await res.clone().text();
    await cache.put(FONT_CSS, res);
    const urls = [...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
    await Promise.allSettled(urls.map(u => cache.add(u)));
}

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll(APP_FILES.map(f => new Request(f, { cache: 'reload' })));
        await cacheFonts(cache).catch(() => {});
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter(n => n.startsWith('kdulator-') && n !== CACHE).map(n => caches.delete(n)));
        await self.clients.claim();
    })());
});

// Serve from cache first (works offline), then refresh the cached copy in the background.
self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    const own = url.origin === self.location.origin;
    const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
    if (!own && !font) return;

    const cached = caches.open(CACHE).then(c => c.match(req, { ignoreVary: true, ignoreSearch: own }));
    const fresh = fetch(req, own ? { cache: 'no-cache' } : undefined).then(async res => {
        if (res.ok) {
            const cache = await caches.open(CACHE);
            await cache.put(req, res.clone());
        }
        return res;
    });
    event.respondWith(cached.then(hit => hit || fresh));
    event.waitUntil(fresh.catch(() => {}));
});
