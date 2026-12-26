// Service-Worker: offline spielbar, Cache-Busting über Inhalts-Hash (tools/update_sw.py)
const VERSION = '__VERSION__';
const CACHE = 'stuntbahn-' + VERSION;
// Datei → Prüfsumme (SHA-256, 16 Zeichen). 2.4.1: Datei für Datei statt addAll in einem Stück (wie Bandenkick 0.18): Unverändertes kommt
// aus der alten Version, schon Geladenes bleibt, wenn die App mittendrin zugeht – ein Update lädt nur, was sich geändert hat.
const HASH = {
  __ASSETS__
};
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
// 2.4.1 (Peter 26.12., iPhone: „FetchEvent.respondWith received an error: TypeError: Load failed“): ein Netzaussetzer bricht nicht mehr ab.
// Netzfehler → bis zu drei weitere Versuche (0,4 / 1,2 / 2,5 s); eine Antwort mit Fehlercode (404) wird durchgereicht wie bisher.
async function ausNetz(req) {
  let fehler;
  for (const ms of [0, 400, 1200, 2500]) {
    if (ms) await warte(ms);
    try { return await fetch(ms ? new Request(req.url, { cache: 'no-cache' }) : req); } catch (e) { fehler = e; }
    if (req.signal && req.signal.aborted) break;   // Seite ist schon weg
  }
  throw fehler;
}
const summe = async (r) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()))].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
async function hole(neu, alte, u) {
  for (const c of [neu, ...alte]) {
    const r = await c.match(u);
    if (r && await summe(r) === HASH[u]) { if (c !== neu) await neu.put(u, r); return; }
  }
  // n42: 'no-cache' fragt mit ETag nach (304 ohne Inhalt, wenn die Datei schon im HTTP-Cache liegt)
  const voll = (x) => new URL(x, self.registration.scope).href;
  let r = await ausNetz(new Request(voll(u), { cache: 'no-cache' }));
  if (r.ok && await summe(r) !== HASH[u]) r = await ausNetz(new Request(voll(u) + '?h=' + HASH[u], { cache: 'reload' }));   // Zwischenspeicher bei GitHub noch alt
  if (!r.ok) throw new Error(u + ' ' + r.status);
  await neu.put(u, r);
}
const eigene = async () => (await caches.keys()).filter((k) => k.startsWith('stuntbahn-') && k !== CACHE);
async function laden(nurFehlende) {
  const neu = await caches.open(CACHE), da = nurFehlende ? new Set((await neu.keys()).map((q) => q.url)) : null;
  const alte = await Promise.all((await eigene()).map((k) => caches.open(k)));
  const rest = Object.keys(HASH).filter((u) => !da || !da.has(new URL(u, self.registration.scope).href));
  await Promise.all(Array.from({ length: 6 }, async () => { while (rest.length) await hole(neu, alte, rest.shift()); }));
}
self.addEventListener('install', (e) => { e.waitUntil(laden().then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(eigene().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Die Seite meldet sich, sobald das Menü steht: fehlt im Speicher etwas, wird es jetzt in Ruhe nachgeladen
self.addEventListener('message', (e) => { if (e.data === 'pruefen') e.waitUntil(laden(true).catch(() => {})); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 2.0: Dokumente unter ff/ (iframe des F&F-Zeichners, ?ff=1) sind eigene Seiten – sie laufen unten durch wie jede Datei
  // (Cache dieser Version, sonst Netz). Vorher bekam jede Navigation die Spielseite, das iframe hätte das Spiel in sich geladen.
  if (req.mode === 'navigate' && url.pathname.indexOf('/ff/') < 0) {
    e.respondWith(caches.match('index.html', { cacheName: CACHE }).then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then((r) => r || ausNetz(req).then((res) => {
    if (res.ok && res.status === 200) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(req, cp)).catch(() => {}); }
    return res;
  })));
});
