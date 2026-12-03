// Stuntbahn klassik → F&F-Zeichner (Schalter ?ff=1): Umrechnung je Bild, rein rechnend (kein DOM, kein three.js).
// Läuft im Browser (src/ff/ffmodus.js) und in Node (ff/proto/S2/node_check.mjs, dort gegen die Fahrbahn der Welt geprüft).
//
// Achsen (ff/notes/B2 §1.1, B3 §2.3/§3.3, B4 §2.4):
//   Welt: klassik und F&F gleich (y oben, x Ost, z Süd, Meter) – die F&F-Welt (ff/proto/S1/build.mjs) übernimmt die
//         klassik-Koordinaten 1:1.
//   Auto: klassik lokal x rechts, y oben, z hinten (vorwärts = −z), Ursprung = car.pos (Federbein-Bezug).
//         F&F lokal X links, Y oben, Z vorn, Ursprung = Boden in der Achsmitte (Radmitte y = Radradius des F&F-Modells).
//   → F&F-Karosserie = klassik-Lage · T(0, Y_BODEN, 0) · Ry(π)  (Ry(π) dreht x und z um; Y_BODEN = Boden unter dem Auto in Ruhe).
//   Räder: F&F rechnet die Räder SEINES Modells (FFR.wheelMats wie st() im Original); aus klassik kommen je Rad nur
//   Einfederung relativ zur Ruhelage (travel = comp − COMP0), Lenkwinkel und Abrollwinkel (B3 §3.3).
//   Vorzeichen (gegen Ys/Xs aus ff/notes/pretty/main.js:7065–7073 geprüft): klassik steer > 0 = rechts, F&F Ys(o) > 0 dreht
//   die Radvorderseite nach +X = links → o = −steer. klassik spin > 0 = vorwärts abrollen (spin.rotation.x = −spin um x rechts),
//   F&F Xs(i) um X links → i = spin (rechte Räder rechnet F&F selbst mit Ys(π)·Xs(−i), ergibt dieselbe Drehung).
import { CAR_DEF } from '../physics/car.js';

const D = CAR_DEF;
/** Ruhe-Einfederung je Rad (m): mass·g/4/k (B3: 0,0455 m) */
export const COMP0 = (D.mass * 9.81) / 4 / D.k;
/** Boden unter dem Auto in Ruhelage, klassik-Auto-lokal y (m): Radmitte (mountY − rest + COMP0) minus Radradius → −0,5395 */
export const Y_BODEN = D.mountY - D.rest + COMP0 - D.wheelR;

/**
 * Karosseriematrix für FFR.frame (spaltenweise, Modellraum F&F → Welt).
 * @param {{x,y,z}|number[]} p Position (klassik car.pos bzw. interpolierte Pose)
 * @param {{x,y,z,w}|number[]} q Lage (Quaternion x, y, z, w)
 * @param {Float32Array|number[]} [out]
 */
export function koerper(p, q, out = new Float32Array(16)) {
  const px = p.x ?? p[0], py = p.y ?? p[1], pz = p.z ?? p[2];
  const x = q.x ?? q[0], y = q.y ?? q[1], z = q.z ?? q[2], w = q.w ?? q[3];
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  // Spalten der klassik-Lage (wie three.js makeRotationFromQuaternion): ex = rechts, ey = oben, ez = hinten
  const ex0 = 1 - (yy + zz), ex1 = xy + wz, ex2 = xz - wy;
  const ey0 = xy - wz, ey1 = 1 - (xx + zz), ey2 = yz + wx;
  const ez0 = xz + wy, ez1 = yz - wx, ez2 = 1 - (xx + yy);
  out[0] = -ex0; out[1] = -ex1; out[2] = -ex2; out[3] = 0;        // X = links  = −rechts
  out[4] = ey0; out[5] = ey1; out[6] = ey2; out[7] = 0;           // Y = oben
  out[8] = -ez0; out[9] = -ez1; out[10] = -ez2; out[11] = 0;      // Z = vorn   = −hinten
  out[12] = px + ey0 * Y_BODEN; out[13] = py + ey1 * Y_BODEN; out[14] = pz + ey2 * Y_BODEN; out[15] = 1;   // Boden/Achsmitte
  return out;
}

/**
 * Zuordnung F&F-Rad v → klassik-Rad k (über die Seiten der Radmitten, nicht über die Reihenfolge).
 * @param {number[][]} ffRaeder Radmitten des F&F-Modells (FFR.models()[ki].wheels, lokal X links, Z vorn)
 * @returns {number[]} je v der klassik-Index in CAR_DEF.wheels / car.wheels
 */
export function radPlan(ffRaeder) {
  return ffRaeder.map((c) => {
    const links = c[0] > 0, vorn = c[2] > 0;
    const k = D.wheels.findIndex((w) => (w.x < 0) === links && (w.z < 0) === vorn);
    if (k < 0) throw new Error('radPlan: kein klassik-Rad für ' + JSON.stringify(c));
    return k;
  });
}

/**
 * Radwerte je F&F-Rad v: o = Lenkwinkel F&F (Ys), i = Abrollwinkel (Xs), t = Federweg relativ zur Ruhe (+ = eingefedert).
 * @param {{comp,steer,spin}[]} raeder klassik car.wheels bzw. Replay-phys().wheels (Reihenfolge CAR_DEF.wheels)
 * @param {number} lenkVersatz Arcade-Drift: Vorderräder zusätzlich (carmesh.js sync), sonst 0
 * @param {number[]} plan radPlan(...)
 */
export function raeder(raeder_, lenkVersatz, plan) {
  return plan.map((k) => {
    const w = raeder_[k] || { comp: COMP0, steer: 0, spin: 0 };
    const vorn = !!D.wheels[k].front;
    const t = Math.max(-0.3, Math.min(0.25, (w.comp ?? COMP0) - COMP0));
    return { o: -((w.steer || 0) + (vorn && lenkVersatz ? lenkVersatz : 0)), i: w.spin || 0, t };
  });
}

/**
 * Kamera für FFR.frame aus einer three.js-PerspectiveCamera (oder gleich gebautem Objekt):
 * pos/quat (Blick −Z, oben +Y), fovY (rad, senkrecht) und Linsenverschiebung (setViewOffset, Cockpit) aus der Projektion.
 */
export function kamera(cam) {
  const P = cam.projectionMatrix && cam.projectionMatrix.elements;
  const fovY = P && P[5] > 0 ? 2 * Math.atan(1 / P[5]) : ((cam.fov || 62) * Math.PI) / 180;
  const sh = P && (Math.abs(P[8]) > 1e-6 || Math.abs(P[9]) > 1e-6) ? [-P[8], -P[9]] : undefined;
  const o = { pos: [cam.position.x, cam.position.y, cam.position.z], quat: [cam.quaternion.x, cam.quaternion.y, cam.quaternion.z, cam.quaternion.w], fovY };
  if (sh) o.shift = sh;
  return o;
}

/** klassik-Lack (#rrggbb bzw. Zahl, sRGB) → linear [r, g, b] für FFR.livery */
export function lackLinear(c) {
  const n = typeof c === 'number' ? c : parseInt(String(c || '#c8102e').replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => +Math.pow(v / 255, 2.2).toFixed(4));
}
