const BUILD = '0.13.0-1797399670';
const CACHE = 'af-' + BUILD;
const OFFLINE = 'index.offline.html';
const FILES = ['index.html', 'index.js', 'index.offline.html', 'index.icon.png', 'index.apple-touch-icon.png', 'index.audio.worklet.js', 'index.audio.position.worklet.js', 'index.wasm', 'index.pck', 'index.manifest.json'];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE)
			.then((c) => c.add(new Request(OFFLINE, { cache: 'reload' })))
			.catch(() => {})
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil((async () => {
		const keys = await caches.keys();
		const old = keys.filter((k) => k !== CACHE);
		await Promise.all(old.map((k) => caches.delete(k)));
		await self.clients.claim();
		if (old.length > 0) {
			const all = await self.clients.matchAll({ type: 'window' });
			all.forEach((c) => c.navigate(c.url).catch(() => {}));
		}
	})());
});

function localName(url) {
	const scope = new URL(self.registration.scope);
	const u = new URL(url);
	if (u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname)) {
		return null;
	}
	return u.pathname.slice(scope.pathname.length);
}

self.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') {
		return;
	}
	const nav = event.request.mode === 'navigate';
	const name = localName(event.request.url);
	if (name === null || (!nav && !FILES.includes(name))) {
		return;
	}
	const key = nav ? 'index.html' : name;
	event.respondWith((async () => {
		const cache = await caches.open(CACHE);
		try {
			const res = await fetch(new Request(event.request.url, { cache: 'no-cache', credentials: 'same-origin' }));
			if (res.ok) {
				cache.put(key, res.clone()).catch(() => {});
			}
			return res;
		} catch (err) {
			const hit = await cache.match(key);
			if (hit) {
				return hit;
			}
			if (nav) {
				const off = await cache.match(OFFLINE);
				if (off) {
					return off;
				}
			}
			return Response.error();
		}
	})());
});

self.addEventListener('message', (event) => {
	if (event.origin !== self.origin) {
		return;
	}
	const msg = event.data || '';
	if (msg === 'claim') {
		self.skipWaiting().then(() => self.clients.claim());
	} else if (msg === 'clear') {
		caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k))));
	} else if (msg === 'update') {
		self.skipWaiting().then(() => self.clients.claim()).then(() => self.clients.matchAll({ type: 'window' })).then((all) => all.forEach((c) => c.navigate(c.url)));
	}
});
