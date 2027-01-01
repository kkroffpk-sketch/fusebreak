/* Fusebreak offline saver. Raise VERSION with every update (it must match index.html). */
const VERSION = '1';
const PREFIX = 'fusebreak-offline-v';
const CACHE = PREFIX + VERSION;
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png'];

/* Download everything fresh, and only keep it if every file arrived and index.html is this version. */
async function save() {
  const got = await Promise.all(FILES.map(async f => {
    const r = await fetch(new Request(f, {cache: 'reload'}));
    if (!r.ok) throw new Error(f + ' ' + r.status);
    return [f, r];
  }));
  for (const [f, r] of got) if (f === './' || f === './index.html') {
    const t = await r.clone().text();
    if (!t.includes('FUSEBREAK_VERSION="' + VERSION + '"')) throw new Error('index.html is not version ' + VERSION + ' yet');
  }
  const c = await caches.open(CACHE);
  await Promise.all(got.map(([f, r]) => c.put(f, r)));
}
async function tell(msg) { for (const c of await self.clients.matchAll({includeUncontrolled: true})) c.postMessage({fusebreak: msg}); }

self.addEventListener('install', e => e.waitUntil(save().then(() => self.skipWaiting(), async err => { await tell('failed'); throw err; })));

/* Remove only this game's own old copies. Other games on the same address are left alone. */
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
  await tell('saved');
})()));

self.addEventListener('message', e => { if (e.data && e.data.fusebreak === 'save') e.waitUntil(save().then(() => tell('saved'), () => tell('failed'))); });

/* Saved copy first, network only if something is missing. */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, {ignoreSearch: true}) || (e.request.mode === 'navigate' && await c.match('./index.html'));
    return hit || fetch(e.request);
  })());
});
