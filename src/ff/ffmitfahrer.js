// Stuntbahn klassik → F&F-Zeichner (Schalter ?ff=1), Etappe S4a: Mitfahrer im F&F-Bild – KI-Gegner, Online-Autos und das
// Geisterauto als weitere F&F-Autos neben dem Spieler. Rein rechnend (kein DOM, kein three.js): läuft im Browser
// (src/ff/ffmodus.js) und in Node (ff/proto/S4/node_mitfahrer.mjs).
//
// Lage: kommt aus derselben Interpolation, mit der klassik das Auto darstellt (gfx/gegnervis.js sync bzw. syncReplay setzt
//   car.root; game/ghost.js sync setzt ghostVis.root) – ffmodus.js liest sie dort ab, gegnerVis bleibt unverändert (karteTick,
//   Namensschilder und Kurzrufe lesen weiter dieselben Lagen). Umrechnung mit derselben Funktion wie beim Spieler
//   (ffmathe.js koerper/raeder).
// Aussehen: je Fahrer einmal festgelegt (Name → Modell-Rang, Lack = klassik-Lack des Fahrers aus ai/gegner.js FAHRER bzw. der
//   Online-Lack), also über das ganze Rennen und über Rennen hinweg gleich – auch wenn der Fahrer bei einem anderen Seed eine
//   andere Startnummer bekommt. Die Lack-Arrays werden zwischengespeichert: F&F lädt je neuer Farbe ein Karosserie-Netz hoch
//   (FFR.livery, B4 §4), dieselben Zahlen erzeugen keinen neuen Upload.
// Räder: je Rad (Einfederung, Lenkung, Abrollen) aus der Physik, wenn klassik sie hat (Rennen, Online); sonst (Replay, Geist:
//   die 15-Hz-Aufzeichnungen haben keine Räder) Lenkwinkel 0 und Abrollwinkel aus dem gefahrenen Weg.
// Geist: Modell des Spielers, helle Lackierung, ohne Kontaktschatten, gerastert durchscheinend (fade < 1: F&F zeichnet das Auto
//   im Durchgang vc.stf des Originals mit Raster-Verwerfen und Glas, ohne Tiefen-Vorpass; unter 0,5 auch ohne Schattenkarte).
//   Die Überblendung setzt der Seitentreiber ff/proto/S4/s4.js an den movers des Autos (kein Eingriff in das Original).
// Mehr als MITFAHRER_MAX fremde Autos: die nächsten zur Kamera.

/** F&F zeichnet bis zu 8 Autos (B4 §2.4: 8 Lampen-/Kontaktschattenplätze): Spieler + 7 */
export const MITFAHRER_MAX = 7;
/** Modell-Rang je Fahrer (ai/gegner.js FAHRER): 1…5 = die fünf F&F-Modelle außer dem des Spielers, aufsteigend. Gleiches Modell
 *  nur bei stark verschiedenem Lack (blau/gelb, grün/karmin, petrol/orange); Bruno (lila) und Hugo (grau) fahren je eins allein. */
export const FAHRER_RANG = { 'Rita Rasant': 1, 'Lotte Looping': 1, 'Kalle Kurve': 2, 'Svenja Schikane': 2, 'Paul Piste': 3, 'Nina Nitro': 3, 'Bruno Blech': 4, 'Hugo Haarnadel': 5 };
/** Geist: helle, leicht bläuliche Lackierung (linear) und Anteil der gezeichneten Pixel (Raster) */
export const GEIST = { lack: [0.8, 0.88, 1.0], fade: 0.42 };
const RAD_R = 0.34;   // m, Abrollwinkel aus dem Weg (Replay/Geist); Größenordnung der F&F-Räder

function hash(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return h >>> 0; }

/** Rang 1…5 → F&F-Modell (0…5 ohne das Modell des Spielers) */
export function modellVonRang(rang, spielerModell = 0) {
  const m = [0, 1, 2, 3, 4, 5].filter((k) => k !== spielerModell);
  return m[(((rang - 1) % 5) + 5) % 5];
}

/** klassik-Lack (#rrggbb bzw. Zahl, sRGB) → linear [r, g, b] (wie ffmathe.js lackLinear, hier ohne Import für die Node-Probe) */
function linear(c) {
  const n = typeof c === 'number' ? c : parseInt(String(c || '#808080').replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => +Math.pow(v / 255, 2.2).toFixed(4));
}

const AUSSEHEN = new Map();
/** Aussehen eines fremden Autos: {model, lack, rang}; einmal je (Name, Lack, Spielermodell) gebaut, danach dasselbe Objekt */
export function aussehen(info, spielerModell = 0) {
  const name = (info && info.name) || '', farbe = info && info.farbe != null ? info.farbe : 0x808080;
  const key = name + '|' + farbe + '|' + spielerModell;
  let a = AUSSEHEN.get(key);
  if (!a) {
    const rang = FAHRER_RANG[name] || 1 + (hash(name || (info && info.id) || '?') % 5);
    a = { model: modellVonRang(rang, spielerModell), lack: linear(farbe), rang };
    AUSSEHEN.set(key, a);
  }
  return a;
}
/** Geist: Modell des Spielers, Geister-Lack (immer dasselbe Array) */
export function geistAussehen(spielerModell = 0) { return { model: spielerModell, lack: GEIST.lack, rang: 0 }; }

/**
 * Mitfahrer je Bild: Quellen (klassik-Lagen) → F&F-Autoeinträge (Format wie das Spielerauto in ffmodus.js).
 * Quelle = { id, info?: {name, farbe}, geist?: bool, pos: {x,y,z}, q: {x,y,z,w}, wheels?: klassik-Räder (comp, steer, spin),
 *            lenkVersatz?, steer? (klassik, rad, + = rechts), v?, brake?, nitro?, air? }
 */
export class Mitfahrer {
  constructor(fm) {
    this.fm = fm;                 // { koerper, raeder } aus ffmathe.js (Node-Probe und Browser benutzen dieselbe Funktion)
    this.cache = new Map();       // id → { body: Float32Array(16), spin, last: [x,y,z], gesehen }
    this.bild = 0;
    this.stats = { quellen: 0, gezeigt: 0, max: 0 };
  }
  /**
   * @param {object[]} quellen
   * @param {number[]} cam Kameraposition [x, y, z] (Auswahl der nächsten MITFAHRER_MAX)
   * @param {number} spielerModell F&F-Modell des Spielers
   * @param {(model:number)=>number[]|null} planVon Radplan je Modell (ffmathe.js radPlan der F&F-Radmitten)
   * @param {object[]} [out] Ziel-Liste (wird angehängt)
   */
  bilde(quellen, cam, spielerModell, planVon, out = []) {
    this.bild++;
    let Q = quellen;
    if (Q.length > MITFAHRER_MAX) {
      Q = Q.map((s) => ({ s, d: (s.pos.x - cam[0]) ** 2 + (s.pos.y - cam[1]) ** 2 + (s.pos.z - cam[2]) ** 2 })).sort((a, b) => a.d - b.d).slice(0, MITFAHRER_MAX).map((x) => x.s);
    }
    for (const s of Q) {
      let C = this.cache.get(s.id);
      if (!C) { C = { body: new Float32Array(16), spin: 0, last: null, gesehen: 0 }; this.cache.set(s.id, C); }
      this.fm.koerper(s.pos, s.q, C.body);
      const A = s.geist ? geistAussehen(spielerModell) : aussehen(s.info, spielerModell);
      const e = { id: s.id, model: A.model, lack: A.lack, body: C.body, v: s.v || 0, brake: s.brake || 0, nitro: s.nitro || 0, shadow: s.geist ? 0 : s.air ? 0.3 : 1 };
      if (s.geist) e.fade = GEIST.fade;
      const plan = s.wheels && planVon ? planVon(A.model) : null;
      if (plan) e.raeder = this.fm.raeder(s.wheels, s.lenkVersatz || 0, plan);
      else {
        // Abrollen aus dem Weg entlang der Fahrtrichtung (Z-Spalte der F&F-Karosserie = vorn); Sprung > 8 m (Reset) zählt nicht
        if (C.last && C.gesehen === this.bild - 1) {
          const dx = s.pos.x - C.last[0], dy = s.pos.y - C.last[1], dz = s.pos.z - C.last[2], d = Math.hypot(dx, dy, dz);
          if (d < 8) C.spin += (dx * C.body[8] + dy * C.body[9] + dz * C.body[10]) / RAD_R;
          if (C.spin > 1e4 || C.spin < -1e4) C.spin %= 2 * Math.PI;
        }
        e.steer = -(s.steer || 0);   // F&F Ys(o) > 0 = links, klassik steer > 0 = rechts (ffmathe.js)
        e.spin = C.spin;
      }
      C.last = C.last || [0, 0, 0]; C.last[0] = s.pos.x; C.last[1] = s.pos.y; C.last[2] = s.pos.z;
      C.gesehen = this.bild;
      out.push(e);
    }
    // nicht mehr gezeigte Autos (Strecke gewechselt, Rennen vorbei) nach einer Weile vergessen
    if (this.bild % 300 === 0) for (const [id, C] of this.cache) if (this.bild - C.gesehen > 600) this.cache.delete(id);
    this.stats.quellen = quellen.length; this.stats.gezeigt = Q.length; this.stats.max = Math.max(this.stats.max, Q.length);
    return out;
  }
}
