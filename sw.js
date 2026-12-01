// Service-Worker der Stuntbahn: offline spielbar. Löst zugleich den Service-Worker der Fassung bis 0.22.0 (eigene Engine,
// gleicher Dateiname sw.js) ab. VERSION = Inhalts-Hash der index.html, gesetzt von build.mjs – diese Datei nicht von Hand ändern,
// die Quelle ist src/sw.js.
const VERSION = '5df29583a5';
const CACHE = 'stuntbahn-' + VERSION;
const ASSETS = ['index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
const BASIS = new URL(self.registration.scope).pathname; // "/stuntbahn/"

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await self.clients.claim();
  // Umstieg von der eigenen Engine (bis 0.22.0): Offene Fenster zeigen noch das alte Spiel aus dem alten Cache. Liegt dessen
  // Code noch im Cache, werden sie einmal neu geladen und zeigen dann die neue Stuntbahn. Danach ist der alte Cache weg
  // (aufraeumen), spätere Fassungen laden nichts mehr neu.
  if (await caches.match('src/main.js', { ignoreSearch: true })) {
    for (const f of await self.clients.matchAll({ type: 'window' })) f.navigate(f.url).catch(() => {});
  }
})()));

// Alte Caches erst löschen, wenn die Seite neu geladen wird – nicht schon beim Aktivieren. Ein noch offenes altes Spiel
// (bis 0.22.0) lädt bis dahin weiter aus seinem Cache, statt mitten im Rennen ins Leere zu greifen. Nur eigene Caches:
// die anderen Spiele liegen auf derselben Herkunft.
const aufraeumen = () => caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('stuntbahn-') && k !== CACHE).map((k) => caches.delete(k))));

// Die Spielseite: zuerst aus dem Netz (immer die neueste Fassung, Kopie in den Cache). Kommt 5 s lang keine Antwort oder
// fehlt das Netz, kommt sie aus dem Cache; eine späte Antwort landet trotzdem noch im Cache und gilt beim nächsten Start.
function seite(e) {
  const cache = caches.open(CACHE);
  // 'no-cache': immer beim Server nachfragen (304, wenn unverändert) – sonst liefert der HTTP-Cache bis zu 10 Minuten die alte Seite
  const netz = fetch(e.request.url, { cache: 'no-cache' });
  e.waitUntil(netz.then((res) => {
    if (!res.ok) return null;
    const kopie = res.clone(); // sofort kopieren, bevor die Seite den Inhalt liest
    return cache.then((c) => c.put('index.html', kopie));
  }).catch(() => {}));
  return Promise.race([netz, new Promise((_, nein) => setTimeout(nein, 5000))])
    .then((res) => { if (!res.ok) throw 0; return res; })
    .catch(() => cache.then((c) => c.match('index.html')).then((r) => r || netz));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    if (url.pathname !== BASIS && url.pathname !== BASIS + 'index.html') return; // andere Dokumente (ref/…) gehen normal ins Netz
    e.respondWith(seite(e));
    e.waitUntil(aufraeumen());
    return;
  }
  // Nur der eigene Cache: caches.match ohne Namen würde alle Caches der Herkunft durchsuchen (alte Fassung, andere Spiele)
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true })).then((r) => r || fetch(req)));
});
