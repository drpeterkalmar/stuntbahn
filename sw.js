// Service-Worker: offline spielbar, Cache-Busting über Inhalts-Hash (tools/update_sw.py)
const VERSION = '7531f7b50d';
const CACHE = 'stuntbahn-' + VERSION;
// Datei → Prüfsumme (SHA-256, 16 Zeichen). 2.4.1: Datei für Datei statt addAll in einem Stück (wie Bandenkick 0.18): Unverändertes kommt
// aus der alten Version, schon Geladenes bleibt, wenn die App mittendrin zugeht – ein Update lädt nur, was sich geändert hat.
const HASH = {
  'assets/car/goblin.glb': '37736c9e3e5edea0',
  'assets/car/goblin_far.glb': 'c419eed0d9ad15e8',
  'assets/car/goblin_lod.glb': 'c7892040b0aabbd9',
  'assets/car/goblin_mid.glb': 'fd1547959782a40d',
  'assets/deco/rocks.glb': '45b7223e113b681a',
  'assets/hdr/sky_1k.hdr': 'fd94c84997b8a3c3',
  'assets/sammlung.bin': 'f427d11e68a59a49',
  'assets/sammlung.json': '599397d40ee34725',
  'assets/sky/sky.jpg': '7c3cb28f078b6f5c',
  'assets/sky/sky.json': '7b5aed3475a1998b',
  'assets/snd/sfx.json': 'e7c456b19bea7f77',
  'assets/snd/sfx.m4a': 'dda8d26f51a545c1',
  'assets/tex/asphalt_arm.ktx2': '84afd885fe78aa9d',
  'assets/tex/asphalt_detail_nor.webp': '65255d1d90a2f0d1',
  'assets/tex/asphalt_diff.ktx2': 'd4b1460ff8850c97',
  'assets/tex/asphalt_nor.ktx2': '03157fa294583bad',
  'assets/tex/concrete_arm.ktx2': 'dcb3298f79fc6f7e',
  'assets/tex/concrete_diff.ktx2': 'c78fea69746f1669',
  'assets/tex/concrete_nor.ktx2': 'f62626ee9c4cbaf4',
  'assets/tex/fir_card_0.webp': 'e2381434dedecb95',
  'assets/tex/fir_card_1.webp': '2e90f8a8a1326e1e',
  'assets/tex/grass_arm.ktx2': 'ac3bb04da93d49c3',
  'assets/tex/grass_diff.ktx2': 'fc38489d792fc4d8',
  'assets/tex/grass_nor.ktx2': '255059c9623fc7e1',
  'assets/tex/gravel_diff.webp': '81c6cb2ec265b2dc',
  'assets/tex/gravel_nor.webp': 'c633854e4c8c42e4',
  'assets/tex/imp/impostor.json': 'ca3e8b45cf815979',
  'assets/tex/imp/tanne0_farbe.webp': '85ef140da801167c',
  'assets/tex/imp/tanne0_nor.webp': '083f947325ac6abd',
  'assets/tex/imp/tanne1_farbe.webp': '128d2ddb283a4e0a',
  'assets/tex/imp/tanne1_nor.webp': '73656281d3dd5658',
  'assets/tex/metal_arm.ktx2': '1eae17af4d77e42d',
  'assets/tex/metal_diff.ktx2': '2e48ccdf68ab9adf',
  'assets/tex/metal_nor.ktx2': 'b6930366da10de17',
  'assets/tex/pad_arm.ktx2': '6fcf51e88202e8b2',
  'assets/tex/pad_diff.ktx2': '49e4d30213146793',
  'assets/tex/pad_nor.ktx2': '2977248c724b05b7',
  'assets/tex/veg_atlas.json': '30ec9fc484ff00ad',
  'assets/tex/veg_atlas.webp': 'ed24315c89362fe4',
  'css/style.css': '4c2e40e0b037dcb8',
  'ff/proto/S4/out/index.html': 'b4ccf2a7c8df2403',
  'icons/apple-touch-icon.png': 'd3b51835b74ee97a',
  'icons/icon-192.png': '103c709c4ee8857b',
  'icons/icon-512.png': '6e5a1afb293be2d3',
  'icons/icon-maskable-512.png': '41d383932385178f',
  'index.html': 'afa334a7ad641fd9',
  'lib/addons/libs/basis/basis_transcoder.js': '8478b5b6d6b74e7d',
  'lib/addons/libs/basis/basis_transcoder.wasm': '6cf17dc889352c42',
  'lib/addons/libs/ktx-parse.module.js': 'f40c491f6c44dde5',
  'lib/addons/libs/meshopt_decoder.module.js': '290e40980860bed5',
  'lib/addons/libs/zstddec.module.js': '5cbf818e842628a4',
  'lib/addons/loaders/GLTFLoader.js': 'd6a2ddf42b914b8a',
  'lib/addons/loaders/HDRLoader.js': 'cf8b90d0a9478ba6',
  'lib/addons/loaders/KTX2Loader.js': '3a3233ce34094430',
  'lib/addons/math/ColorSpaces.js': 'cc35c01c793cd17c',
  'lib/addons/utils/BufferGeometryUtils.js': 'aba9507c8d98a4e1',
  'lib/addons/utils/SkeletonUtils.js': '6c660e1682721267',
  'lib/addons/utils/WorkerPool.js': '5ac7095fd566bc9a',
  'lib/three.core.min.js': 'c001a388abbe6958',
  'lib/three.module.min.js': 'f6079427efb0eef1',
  'manifest.webmanifest': '182d06517d57d741',
  'src/ai/autopilot.js': 'f3750b07bbe5c39f',
  'src/ai/drift.js': '0cc347110897be9a',
  'src/ai/gegner.js': 'b6170962f5624010',
  'src/ai/ideal.js': '2feca67e93b9dfb1',
  'src/ai/profile.js': '9847a00fcd45dd4b',
  'src/audio/sound.js': '64d8207235e2c2c7',
  'src/build.js': '560a16edd76b01ff',
  'src/core/arcadedrift.js': '486909141e2db27e',
  'src/core/gforce.js': 'dfee868a63819bd7',
  'src/core/glatt.js': 'c649b47c729e65d0',
  'src/core/showspeed.js': 'fcb0591bee53a610',
  'src/core/util.js': '5115ee28efc7d6c3',
  'src/ff/ffeffekte.js': '9ca56ff2bc7e12ba',
  'src/ff/ffexport.js': 'ec9a0af61bf1193c',
  'src/ff/fflook.js': '0bbb5837aec340c4',
  'src/ff/ffmathe.js': 'f8578cd18610e5fa',
  'src/ff/ffmitfahrer.js': 'eb40f30e99e5842f',
  'src/ff/ffmodus.js': '6f2ea1a2f4c2cf7e',
  'src/ff/ffrand.js': 'ffca1c5df1c38f9b',
  'src/ff/ffwelt.js': '04223273cf5fd25b',
  'src/ff/ffweltbau.js': '81d837af8f17655a',
  'src/ff/ffweltworker.js': '42c03ce944f69db1',
  'src/game/action.js': 'e1086d25f21ec9f1',
  'src/game/cinecam.js': '0e0d573c11bc5e43',
  'src/game/ghost.js': '7db04d5bf1a66093',
  'src/game/highlights.js': 'ede8780b19ebc744',
  'src/game/input.js': 'd05c4dfd1df51853',
  'src/game/jumpassist.js': '0e1351ea29f3890c',
  'src/game/lohn.js': 'd7692fc39c3de4d5',
  'src/game/mut.js': '46af071b5c43ea72',
  'src/game/online.js': 'bc5a42b1e8f111ba',
  'src/game/onlineprobe.js': '0b873f7f39341f8f',
  'src/game/onlinespiel.js': '9128804215c2acef',
  'src/game/onlinestrecke.js': 'd93425fc383bfbd1',
  'src/game/race.js': '4437513d11d63785',
  'src/game/rennfeld.js': 'eb5ee7bbe4f892c0',
  'src/game/replay.js': 'e6f60809f4592b25',
  'src/game/sammlung.js': 'b77104cc38b58e0d',
  'src/game/stern.js': 'b96bd6ce68703a60',
  'src/game/store.js': '4bfdaf17167d4923',
  'src/game/stunts.js': '25e476dcccebcbdb',
  'src/game/trklib.js': 'f9e6f0ff8d1b69a9',
  'src/game/warn.js': '164c89894f64bd65',
  'src/game/zielshow.js': '5d220a3a6582375c',
  'src/game/zielstunt.js': 'feec21064c33944e',
  'src/gfx/camera.js': 'bf22b32f13899340',
  'src/gfx/carlod.js': '67c3c9b34a6717b8',
  'src/gfx/carmesh.js': 'b5bf37eaa55699f1',
  'src/gfx/cockpit.js': 'e29d26457c962bea',
  'src/gfx/cockpitmat.js': 'c1e1fe5a4cb487d6',
  'src/gfx/deco.js': '13398c36396b1ed4',
  'src/gfx/deko.js': '1aeca07a8a179c3b',
  'src/gfx/env.js': '084453f9b02e976b',
  'src/gfx/fx.js': '3b02aa094c60f183',
  'src/gfx/gauges.js': 'd9d7061574240571',
  'src/gfx/gegnervis.js': '6b2ebb37bf3960ff',
  'src/gfx/jumpdeck.js': 'ab9ba2ed43116a70',
  'src/gfx/kern/autopilot.js': '9804180ee7af0a23',
  'src/gfx/kern/impostor.js': '89bcb2648cfa94f4',
  'src/gfx/kern/oktaeder.js': '4645c1f37da00938',
  'src/gfx/kern/reflex.js': '4daa895d0b924cc8',
  'src/gfx/kern/startprobe.js': 'f0d7c3697f819a3a',
  'src/gfx/kern/taau.js': '02b3ba5ccd444d7d',
  'src/gfx/kern/taau_mathe.js': '3a977f59f7ec08a2',
  'src/gfx/kinolook.js': '50786f60fff09d3f',
  'src/gfx/kulisse.js': 'a070d257d34f48ad',
  'src/gfx/kulisse2.js': 'e93a302ef143d73c',
  'src/gfx/lineviz.js': 'cc1be5a3342eb6c9',
  'src/gfx/materials.js': '9fe6d86b050a1a47',
  'src/gfx/minikarte.js': '4e9575cfc1f8f239',
  'src/gfx/post.js': 'a0ae9ca76f4c7aad',
  'src/gfx/pyro.js': '4574b1841054b8ab',
  'src/gfx/quality.js': '77853d645c421b02',
  'src/gfx/schadenlook.js': '55cf00685943472f',
  'src/gfx/schadenvis.js': 'd9fefa468632bd5b',
  'src/gfx/scheibe.js': '05fb3a8e51820724',
  'src/gfx/schmuck.js': '59a41edd2eb7e877',
  'src/gfx/themes.js': 'd841cc82db147c7e',
  'src/gfx/tiere.js': '35b89d3c467da4ba',
  'src/gfx/tierform.js': 'cf6459db74f9a9ba',
  'src/gfx/uno.js': 'c700a0d6ac17b016',
  'src/gfx/wetter.js': 'e910d84e9c5675de',
  'src/gfx/world.js': 'fae473bbab2e950a',
  'src/gfx/zeit.js': '0da89b5757d86836',
  'src/main.js': '01e84b85b697d50d',
  'src/net/bc.js': '3edf2e382b75c73e',
  'src/net/code.js': '9c96f5ac733397c6',
  'src/net/fake.js': '0c78e23d4b6ef124',
  'src/net/index.js': 'd0a843347ea8be66',
  'src/net/paket.js': '602e5a25f6e09e26',
  'src/net/puffer.js': '17283aab1099a28b',
  'src/net/sitzung.js': '85c9661f004eb8a2',
  'src/net/trystero.js': 'f9938198b74aa578',
  'src/net/uhr.js': '7a5ada9ccd5c391f',
  'src/physics/air.js': 'b6729a7a4489c75c',
  'src/physics/arcade.js': '34acf11ee2e81f04',
  'src/physics/autoauto.js': '8ff6f334cf17335e',
  'src/physics/car.js': '0510c4559115e7dd',
  'src/physics/collide.js': '821ad41831da2522',
  'src/physics/extras.js': '85e1f3fb10d402d5',
  'src/physics/schaden.js': '2953e6e4455fbf8e',
  'src/track/build.js': 'b2c1862c43fc0cea',
  'src/track/deco.js': 'c59e2f1c69a3017b',
  'src/track/defs.js': '2beaf35a4f5a9061',
  'src/track/gelaende.js': 'b35db8d5d242fa0f',
  'src/track/generator.js': '6a4ececd10d1db7e',
  'src/track/generator3d.js': 'f8838b9e92b4faac',
  'src/track/generatorG.js': '221ce280e8e74948',
  'src/track/kartegeo.js': 'be92499fc7a15e3b',
  'src/track/kulisse.js': 'c45c1b2e785145d3',
  'src/track/kulisse2.js': 'bb588a4eae765bc5',
  'src/track/obstacles.js': 'c04d9b6ad8127c77',
  'src/track/pflicht.js': 'dc2732cf1ed16467',
  'src/track/pieces.js': '72ccfaffacc3fb36',
  'src/track/pieces_3d.js': 'b848746075de7b5e',
  'src/track/pieces_gel.js': '3e03e45ee6f3970a',
  'src/track/pieces_hind.js': 'a6bc31f9e43af2df',
  'src/track/pieces_trk.js': 'b571e30cb53233ef',
  'src/track/pruefung.js': '14ba3bc56a7f9237',
  'src/track/pruefung_worker.js': 'c75c6034388c2f44',
  'src/track/scenery.js': '1973bdd7219593a5',
  'src/track/selten.js': 'c87fe370859a88de',
  'src/track/showcase.js': '59933a5ae19d5e4d',
  'src/track/terrgrid.js': '558e5ccfcf1a81c6',
  'src/track/themes.js': 'bf9fff7aa166d042',
  'src/track/trk.js': 'ea65e507e2b84454',
  'src/track/trkdesign.js': '6baabdcd08255c8c',
  'src/track/trkelems.js': 'b1664fedc63c0073',
  'src/track/trkgen.js': 'c56568fac339270f',
  'src/track/trkimport.js': 'f5be5b4739e09677',
  'src/track/trkterrain.js': '09122b4d94796029',
  'src/track/tunnel.js': 'f46572704e8c6be0',
  'src/track/vao.js': '372b649b25027aef',
  'src/track/verify.js': 'cf5acb6ea5f48003',
  'src/track/wetter.js': 'd8c674674463673b',
  'src/track/zeit.js': 'f0b42bf9c6fd176b',
  'src/ui/cliprec.js': '6f83a042cb7e987e',
  'src/ui/gmeter.js': 'ff8d066c5b35e741',
  'src/ui/minimap.js': '4c25e8ff65acbc0b',
  'src/ui/n40optionen.js': '3212e5d8bb0b0a05',
  'src/ui/online.js': '4984d2da902cc7fc',
  'src/ui/qr.js': '9c5698db8f76c031',
  'src/ui/ui.js': 'bc348f66ee80a717'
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
