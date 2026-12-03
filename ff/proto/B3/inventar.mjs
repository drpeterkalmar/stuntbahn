// B3 – Szenen-Inventar der klassik-Welt ohne Browser: baut die Welt wie main.js loadTrack (gfx/world.js buildWorld mit den
// echten Materialien aus gfx/materials.js makeMaterials) plus Himmel, Heldenauto (GLB), Geist, Bremslichter, Partikel/Spuren
// (gfx/fx.js), Feuerwerk, Ideallinie, Vögel, Luft-Teilchen, Cockpit-Szene – und listet je Objekt Art, Material, Ecken,
// Dreiecke, Instanzen, Schatten/Ebenen. three.js nur als Datenbibliothek: Renderer, Canvas, Texturen und fetch sind
// Attrappen (keine Pixel, keine GPU). Ergebnis: ff/proto/B3/out/inventar.json + Kurzliste auf stdout.
// Aufruf: nice -n 10 node --max-old-space-size=600 ff/proto/B3/inventar.mjs [--seed=4711] [--d=1] [--tier=2]
import fs from 'fs';
import path from 'path';
import url from 'url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);

// ---------- Attrappen (nur für diesen Prozess) ----------
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const fakeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: () => ctx2d, addEventListener() {}, toDataURL: () => '' });
globalThis.document = { createElement: fakeCanvas, createElementNS: fakeCanvas, body: { dataset: {}, appendChild() {} }, querySelector: () => null, querySelectorAll: () => [] };
globalThis.matchMedia = () => ({ matches: false });
globalThis.self = globalThis;   // meshopt_decoder/GLTFLoader fragen self ab
globalThis.ProgressEvent = class { constructor(type, o = {}) { this.type = type; Object.assign(this, o); } };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
const RealResponse = Response;
const gelesen = [];
globalThis.fetch = async (req) => {
  const u = typeof req === 'string' ? req : req.url;
  const p = path.join(ROOT, u.replace(/^\.\//, '').split('?')[0]);
  const buf = fs.readFileSync(p);
  gelesen.push([u, buf.length]);
  return new RealResponse(buf, { status: 200, headers: { 'Content-Length': String(buf.length) } });
};
await imp('tests/node/three_haken.mjs');
const THREE = await import('three');
// Texturen: keine Bilder laden, leere Textur mit Platzhalter-Bild (Name merken)
const texNamen = new Set();
THREE.TextureLoader.prototype.load = function (u, onLoad) { const t = new THREE.Texture(); t.image = { width: 4, height: 4, data: null }; t.name = String(u).slice(0, 80); texNamen.add(String(u).startsWith('blob:') ? 'blob:(GLB-Bild)' : String(u)); if (onLoad) setTimeout(() => onLoad(t), 0); return t; };
THREE.TextureLoader.prototype.loadAsync = function (u) { return new Promise((res) => this.load(u, res)); };
const fakeRenderer = { setRenderTarget() {}, clear() {}, compile() {}, capabilities: { getMaxAnisotropy: () => 8, isWebGL2: true }, getContext: () => null, extensions: { has: () => false }, info: { render: { calls: 0 } }, getPixelRatio: () => 1 };

const { generate } = await imp('src/track/generator.js');
const { verifySync } = await imp('src/track/verify.js');
const { THEMES, themeFor } = await imp('src/track/themes.js');
const { MAT } = await imp('src/track/defs.js');
const { makeMaterials } = await imp('src/gfx/materials.js');
const { buildWorld, STATIC_LAYER } = await imp('src/gfx/world.js');
const { loadDecoAssets } = await imp('src/gfx/deco.js');
const { makeSky, sunDirFromUV } = await imp('src/gfx/env.js');
const { makeBirds, AirMotes, makeBrakeLights, DEKO } = await imp('src/gfx/deko.js');
const { CarFX } = await imp('src/gfx/fx.js');
const { PyroFX } = await imp('src/gfx/pyro.js');
const { pyroGeo } = await imp('src/game/zielshow.js');
const { LineViz } = await imp('src/gfx/lineviz.js');
const { glowMesh } = await imp('src/gfx/zeit.js');

const SEED = +arg('seed', 4711), DIFF = +arg('d', 1), TIER = +arg('tier', 2);
const fehler = [];
const versuch = async (was, f) => { try { return await f(); } catch (e) { fehler.push(`${was}: ${e && e.message}`); return null; } };

const v = verifySync(generate(SEED, DIFF, {}));
const env = v.env, track = env.track;
const themeId = themeFor(v.layout, 'land', null) || 'land';
const M = makeMaterials(fakeRenderer);
await versuch('loadDecoAssets', () => loadDecoAssets());
const scene = new THREE.Scene();
const sky = await versuch('makeSky', () => makeSky({ cutV: 0.544, horizon: [0.744, 0.758, 0.799] }, null, { clouds: DEKO }));
if (sky) scene.add(sky);
const sun = new THREE.DirectionalLight(0xfff1dc, 3); sun.castShadow = true; sun.userData.dir = sunDirFromUV(0.595, 0.234); scene.add(sun, sun.target);
const th = { id: themeId, def: THEMES[themeId], veg: null, horizon: new THREE.Color(0.744, 0.758, 0.799), seed: v.layout.seed || v.layout.meta?.seed || 1 };
const t0 = performance.now();
const world = await versuch('buildWorld', () => buildWorld(track, M, { world: env.world, tier: TIER, ideal: env.ideal, prof: env.prof, deco: true, impostor: null, theme: th }));
const msWelt = performance.now() - t0;
if (world) scene.add(world);
const birds = DEKO ? await versuch('makeBirds', () => makeBirds(track, th.id, TIER, th.seed)) : null;
if (birds && world) world.add(birds);
// Auto (wie main.js boot: makeCar, Bremslichter, Scheinwerfer-Leuchtpunkte, Geist)
const { makeCar, loadCarModel } = await imp('src/gfx/carmesh.js');
const carVis = await versuch('makeCar', async () => { await loadCarModel(); return makeCar({ color: 0xa3120e, contact: true }); });
let carInfo = null;
if (carVis) {
  scene.add(carVis.root);
  if (DEKO) await versuch('makeBrakeLights', () => makeBrakeLights(carVis.root));
  const hg = glowMesh([-0.52, 0.52].map((x) => ({ x, y: -0.08, z: -2.36, s: 0.6, c: [7, 6.8, 6.2], kind: 4, ph: 0 })), 'scheinwerfer-glanz'); hg.visible = false; carVis.root.add(hg);
  const box = new THREE.Box3();
  carVis.root.updateMatrixWorld(true);
  carVis.root.traverse((o) => { if (o.isMesh && !o.userData.fx && o.geometry) { let fx = false; for (let a = o; a; a = a.parent) if (a === carVis.flames.grp) fx = true; if (!fx) box.expandByObject(o); } });
  carInfo = { rVis: carVis.rVis, tris: carVis.tris, carBox: { min: box.min.toArray().map((x) => +x.toFixed(3)), max: box.max.toArray().map((x) => +x.toFixed(3)) }, radBasis: Object.fromEntries(Object.entries(carVis.wheels).map(([k, W]) => [k, W.base.toArray().map((x) => +x.toFixed(4))])) };
  const ghost = await versuch('Geist', () => makeCar({ color: 0xffffff, contact: false }));
  if (ghost) { ghost.root.name = 'geist'; ghost.root.visible = false; scene.add(ghost.root); }
}
const fx = await versuch('CarFX', () => new CarFX(scene));
const pyro = await versuch('PyroFX', () => { const p = new PyroFX(scene); p.prepare(pyroGeo(track), { tier: TIER, best: false, easy: true, seed: 'vorwaermen' }); p.hide(); return p; });
const lv = await versuch('LineViz', () => { const l = new LineViz(scene); l.build(env.ideal, env.prof, track); return l; });
const air = DEKO ? await versuch('AirMotes', () => { const a = new AirMotes(scene); a.set(th.id, TIER, sun.userData.dir, null, false); return a; }) : null;
// Cockpit: eigene Szene (zweiter Durchgang über dem Weltbild)
const { Cockpit } = await imp('src/gfx/cockpit.js');
const cockpit = carVis ? await versuch('Cockpit', () => new Cockpit(null, carVis.mats.paint, { tier: TIER })) : null;

// ---------- Inventar ----------
const matName = (m) => {
  if (!m) return null;
  for (const [k, id] of Object.entries(MAT)) if (M[id] === m) return `M[MAT.${k}]`;
  for (const k of ['grass', 'water', 'portal']) if (M[k] === m) return `M.${k}`;
  if (Array.isArray(M.tree) && M.tree.includes(m)) return `M.tree[${M.tree.indexOf(m)}]`;
  return `${m.type}${m.name ? ' „' + m.name + '“' : ''}`;
};
const art = (o) => (o.isInstancedMesh ? 'InstancedMesh' : o.isSkinnedMesh ? 'SkinnedMesh' : o.isPoints ? 'Points' : o.isLineSegments ? 'LineSegments' : o.isLine ? 'Line' : o.isSprite ? 'Sprite' : o.isMesh ? 'Mesh' : null);
function inventar(root, wurzel) {
  const L = [];
  root.traverse((o) => {
    const a = art(o);
    if (!a) return;
    const g = o.geometry, pos = g && g.attributes.position;
    const ig = g && g.isInstancedBufferGeometry ? g.instanceCount : null;
    const tris = !g ? 0 : g.index ? g.index.count / 3 : pos ? pos.count / 3 : 0;
    const inst = o.isInstancedMesh ? o.count : ig != null && ig !== Infinity ? ig : 1;
    const mats = [].concat(o.material || []);
    let pfad = []; for (let p = o.parent; p && p !== root; p = p.parent) pfad.unshift(p.name || p.type);
    L.push({ wurzel, name: o.name || '(ohne Name)', pfad: pfad.join('/'), art: a, mat: mats.map(matName), matTyp: [...new Set(mats.map((m) => m.type))], shaderPatch: mats.some((m) => !!m.onBeforeCompile && m.onBeforeCompile.toString().length > 30), ecken: pos ? pos.count : 0, dreiecke: Math.round(tris), instanzen: inst, dreieckeGesamt: Math.round(tris * (inst || 1)), attr: g ? Object.keys(g.attributes) : [], sichtbar: o.visible, wirft: o.castShadow, empf: o.receiveShadow, statisch: o.layers.isEnabled(STATIC_LAYER), renderOrder: o.renderOrder, frustumCulled: o.frustumCulled, matrixAuto: o.matrixAutoUpdate, transparent: mats.some((m) => m.transparent), blending: mats.map((m) => m.blending) });
  });
  return L;
}
const liste = [...inventar(scene, 'scene'), ...(cockpit && cockpit.scene ? inventar(cockpit.scene, 'cockpit.scene') : [])];
// MAT-ID → Material
const matTab = {};
for (const [k, id] of Object.entries(MAT)) { const m = M[id]; matTab[`${id} ${k}`] = m ? { typ: m.type, maps: ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'emissiveMap'].filter((x) => m[x]).map((x) => `${x}:${m[x].name || '?'}`), vertexColors: !!m.vertexColors, transparent: !!m.transparent, color: m.color ? '#' + m.color.getHexString() : null, roughness: m.roughness, metalness: m.metalness, patch: !!m.onBeforeCompile } : null; }
for (const k of ['grass', 'water', 'portal']) { const m = M[k]; matTab[k] = m ? { typ: m.type, maps: ['map', 'normalMap', 'roughnessMap', 'aoMap'].filter((x) => m[x]).map((x) => `${x}:${m[x].name || '?'}`), vertexColors: !!m.vertexColors, transparent: !!m.transparent, patch: !!m.onBeforeCompile } : null; }
matTab.tree = (M.tree || []).map((m) => ({ typ: m.type, map: m.map && m.map.name, alphaTest: m.alphaTest, alphaToCoverage: m.alphaToCoverage }));
// Batches der Strecke: MAT-ID je Batch
const batches = {};
for (const b of track.batches) { const k = b.mat; batches[k] = batches[k] || { n: 0, dreiecke: 0 }; batches[k].n++; batches[k].dreiecke += b.idx.length / 3; }

const out = { strecke: `${SEED}-${DIFF}`, thema: themeId, tier: TIER, ms_buildWorld: Math.round(msWelt), weltStats: world && world.userData.stats, batchesJeMat: batches, materialien: matTab, auto: carInfo, objekte: liste, dateienGelesen: gelesen, texturen: [...texNamen], fehler };
const OUT = path.join(HERE, 'out/inventar.json');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
// Kurzliste: je Name zusammengefasst
const sum = new Map();
for (const o of liste) { const k = `${o.wurzel}|${o.name.replace(/@\d+$/, '@*')}|${o.art}|${o.mat.join('+')}`; const s = sum.get(k) || { n: 0, tris: 0, inst: 0 }; s.n++; s.tris += o.dreieckeGesamt; s.inst += o.instanzen; sum.set(k, s); }
console.log(`Strecke ${out.strecke}, Thema ${themeId}, Stufe ${TIER}: ${liste.length} Zeichen-Objekte, buildWorld ${out.ms_buildWorld} ms, Fehler: ${fehler.length ? fehler.join(' | ') : 'keine'}`);
for (const [k, s] of [...sum].sort((a, b) => b[1].tris - a[1].tris)) console.log(`${String(s.n).padStart(3)}× ${k}  Dreiecke ${s.tris}${s.inst > s.n ? `  Instanzen ${s.inst}` : ''}`);
console.log(`RSS ${Math.round(process.memoryUsage().rss / 1048576)} MB → ${path.relative(ROOT, OUT)}`);
process.exit(0);
