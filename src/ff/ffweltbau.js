// Welt für den F&F-Zeichner aus dem Rezept (layout) der Strecke, die im Spiel gerade geladen ist (Etappe S3: jede Strecke).
// Reines ES-Modul ohne DOM- und Node-Aufrufe: Browser-Worker (src/ff/ffweltworker.js) und Node (ff/proto/S3/korpus.mjs,
// ff/proto/S3/neutral.mjs).
// Die Strecke wird noch einmal gebaut wie prepare() im Spiel (track/verify.js): dieselbe Funktion buildTrack, dasselbe layout –
// Variante und Entschärfung durch die Autopilot-Prüfung stecken in layout.pieces. Zusatz tagCol (Stück je Kollisionsdreieck,
// sonst gleich), den der Export für die Bahnmeter der Fahrbahn-Eckpunkte braucht. Ob es dieselbe Strecke ist, auf der die
// Physik fährt, zeigt der Linien-Schlüssel (Prüfsumme der Fahrlinie), den das Spiel gegen env.track.line vergleicht.
import { buildTrack } from '../track/build.js';
import { planDeco } from '../track/deco.js';
import { streckeExport } from './ffexport.js';
import { baueWelt } from './ffwelt.js';

/** Prüfsumme der Fahrlinie (FNV-1a über die Float32-Bitmuster von x, y, z und s je Punkt) + Punktzahl */
export function linienSchluessel(L) {
  const f = new Float32Array(4), u = new Uint32Array(f.buffer);
  let h = 0x811c9dc5;
  for (let i = 0; i < L.n; i++) {
    f[0] = L.px[i]; f[1] = L.py[i]; f[2] = L.pz[i]; f[3] = L.s[i];
    for (let k = 0; k < 4; k++) { h ^= u[k]; h = Math.imul(h, 0x01000193) >>> 0; }
  }
  return L.n + ':' + (h >>> 0).toString(16).padStart(8, '0');
}

/** Streckenart für world.quelle.art (nur Angabe, wie dump.mjs sie aus den Schaltern bildet) */
export function artVon(meta = {}) {
  const k = String(meta.key || '');
  if (k.startsWith('sam-')) return 'sammlung';
  if (meta.imported) return 'trk';
  if (k === 'galerie' || k.startsWith('galerie')) return 'galerie';
  if (meta.gel) return 'gel';
  if (meta.d3) return '3d';
  return meta.seed != null ? 'flat' : 'demo';
}

/**
 * @param layout Rezept der Strecke (env.layout im Spiel)
 * @param o { rand = true ('leicht' = einfachere Figuren fürs Handy; 2.4: Streckenrand – Banden, Tribünen, Zuschauer … nach dem Plan von klassik; false = leer wie bis 2.3),
 *   art, verify, ansichten = false (Fotokameras kurve/stunt/oben), treeMax = 160, fortschritt(anteil, text) }
 * @returns { welt, fehler, log, info: { schluessel, ms, … } }
 */
export function weltAusLayout(layout, o = {}) {
  const fort = o.fortschritt || (() => {});
  const t0 = performance.now();
  fort(0.05, 'Strecke bauen');
  const track = buildTrack(layout, { tagCol: true });
  const t1 = performance.now();
  fort(0.4, 'Fahrbahn und Gelände exportieren');
  // Standorte wie in der alten Grafik (planDeco, Stufe 1 = Handy); geht der Plan schief, fehlt nur der Streckenrand
  let plan = null, planFehler = null;
  if (o.rand !== false) try { plan = planDeco(track, { tier: 1, seed: layout.seed || 1, themeId: 'land' }); } catch (x) { planFehler = String((x && x.message) || x).slice(0, 200); }
  const X = streckeExport(track, layout, { art: o.art ?? artVon(layout.meta), verify: o.verify ?? null, werkzeug: 'src/ff/ffweltbau.js', plan });
  const t2 = performance.now();
  fort(0.65, 'Welt bauen');
  const R = baueWelt(X, { ansichten: !!o.ansichten, treeMax: o.treeMax ?? 160, randLeicht: o.rand === 'leicht' });
  const t3 = performance.now();
  const r = (x) => Math.round(x);
  return { welt: R.welt, fehler: R.fehler, log: R.log, ...(o.mitExport ? { export: X } : {}),
    info: { ...R.info, ...(planFehler ? { planFehler } : {}), schluessel: linienSchluessel(track.line), key: layout.meta && layout.meta.key, ms: { bau: r(t1 - t0), export: r(t2 - t1), welt: r(t3 - t2), gesamt: r(t3 - t0) } } };
}

/** alle ArrayBuffer eines Objekts (je einmal) – Transferliste für postMessage */
export function puffer(o, out = [], seen = new Set()) {
  if (!o || typeof o !== 'object') return out;
  if (ArrayBuffer.isView(o)) { if (!seen.has(o.buffer)) { seen.add(o.buffer); out.push(o.buffer); } return out; }
  if (Array.isArray(o)) { for (const v of o) puffer(v, out, seen); return out; }
  for (const k in o) puffer(o[k], out, seen);
  return out;
}

/** Größe der Welt: Bytes der Zahlenfelder, Dreiecke (Straßen-Shader, Statik), Bäume, Kacheln */
export function weltMasse(W) {
  let bytes = 0, stat = 0, baeume = 0;
  for (const b of puffer(W)) bytes += b.byteLength;
  for (const id in W.chunks) { const c = W.chunks[id]; for (const t of c.tris) stat += t.pos.length / 9; for (const p of c.props) if (p.tree != null) baeume++; }
  return { mb: Math.round(bytes / 1e4) / 100, fahrbahnDreiecke: W.road.ix.length / 3, statikDreiecke: stat, baeume, kacheln: Object.keys(W.chunks).length };
}
