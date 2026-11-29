// Mut-Tor (Spielspaß n2, Idee D1 „Risiko gegen Belohnung in der ersten Minute“, Peter 28.11.2026: „alles umsetzen“).
// Auf Sportlich/Irre steht vor einigen schnellen Kurven ein goldenes Tor auf der INNENSEITE, also gegenüber der Ideallinie.
// Wer hindurchfährt, bekommt sofort Nitro (bereit + Vorrat wie ein guter Stunt) – kommt aber von der falschen Seite und zu
// schnell in die Kurve (Abflug-/Crash-Gefahr). Wer sicher fahren will, bleibt außen. Bahn, Kollision und Ideallinie bleiben
// unverändert; das Tor ist keine Abkürzung (gleicher Weg, Peters Regel „Abkürzen darf sich nicht lohnen“ gilt weiter).
// Reine Funktionen. Standard aus (Messung n2: kein Zeitgewinn, kein Mehr-Risiko für den Bot), ?mut=1 = Tore an.
const Q = globalThis.location ? new URLSearchParams(globalThis.location.search) : new URLSearchParams();
export const MUT = {
  an: Q.get('mut') === '1',   // Standard AUS: Messung tools/mut_mess.mjs verfehlt die Ziele (BERICHT n2), ?mut=1 = an
  minDiff: 2,          // ab Sportlich
  vorApex: [30, 70],   // Tor so viele Meter vor dem Scheitel (Anbremszone)
  rand: 1.7,          // Tormitte so weit innerhalb der Fahrbahnkante (m)
  breite: 3.4,         // Torbreite (m): Wagenmitte höchstens breite/2 neben der Tormitte
  abstand: 2.5,        // mindestens so weit neben der Ideallinie (sonst keine echte Wahl)
  erstAb: 140,         // erstes Tor frühestens nach so vielen Metern (nach dem Start)
  luecke: 420,         // Abstand zwischen zwei Toren (m)
  max: 3,              // höchstens so viele Tore je Runde
  pts: 30,             // Stunt-Punkte (Nitro-Gutschrift wie ein guter Sprung)
  schub: 1.2,          // Mut-Schub: so viele Sekunden Schub direkt am Tor, OHNE Tempo-Deckel – man kommt schneller in die Kurve
  schubK: 0.9,         // Stärke relativ zum Nitro
};

// Tore setzen: L = Basislinie, I = Ideallinie (I.off, I.apex), bad(i) = Stunt-/Luft-/Sprungzone
// Liefert [{ idx, lat, side }] – lat = Seitenversatz der Tormitte zur Basislinie (m, +B)
// s0 = Bogenlänge des Starts (Rundkurs: Abstände ab dort, über das Linienende hinweg)
export function placeMut(L, I, bad, o = MUT, s0 = 0) {
  if (!I || !I.apex || !I.off) return [];
  const out = [], n = L.n;
  const rel = (i) => (L.closed ? (((L.s[i] - s0) % L.total) + L.total) % L.total : L.s[i] - s0);
  let lastS = -1e9;
  const apexes = [...I.apex].sort((a, b) => rel(a.i) - rel(b.i));
  for (const A of apexes) {
    if (out.length >= o.max) break;
    const sA = L.s[A.i];
    let g = -1;
    // Punkt im Fenster vor dem Scheitel, möglichst nah an dessen Mitte
    const mitte = (o.vorApex[0] + o.vorApex[1]) / 2;
    for (let j = A.i, bd = 1e9; j >= 0; j--) {
      const d = sA - L.s[j];
      if (d > o.vorApex[1]) break;
      if (d < o.vorApex[0]) continue;
      if (Math.abs(d - mitte) < bd) { bd = Math.abs(d - mitte); g = j; }
    }
    if (g < 0 || rel(g) < o.erstAb || rel(g) - lastS < o.luecke || rel(g) > rel(A.i)) continue;
    // ganzes Stück vom Tor bis 25 m hinter den Scheitel ohne Stunts/Luft/Sprung
    let ok = true;
    for (let j = g; j < n && L.s[j] <= sA + 25; j++) if (bad(j)) { ok = false; break; }
    for (let j = g; j >= 0 && L.s[g] - L.s[j] <= 15; j--) if (bad(j)) { ok = false; break; }
    if (!ok) continue;
    const lat = A.side > 0 ? L.hi[g] - o.rand : L.lo[g] + o.rand;
    if (!(L.hi[g] - L.lo[g] > 2 * o.rand + 1)) continue;
    if (Math.abs(I.off[g] - lat) < o.abstand) continue;
    out.push({ idx: g, lat, side: A.side, apex: A.i, s: rel(g) });
    lastS = rel(g);
  }
  // Rundkurs: letztes Tor nicht dicht vor dem ersten der nächsten Runde
  if (L.closed && out.length > 1 && L.total - out[out.length - 1].s + out[0].s < o.luecke) out.pop();
  return out;
}

// Seitenversatz eines Punkts zur Basislinie an Index i (m, +B)
export function latAt(L, i, x, y, z) {
  return (x - L.px[i]) * L.bx[i] + (y - L.py[i]) * L.by[i] + (z - L.pz[i]) * L.bz[i];
}

// Durchfahrt prüfen: Wagenmitte innerhalb der Torbreite und am Boden
export function mutTreffer(gate, lat, amBoden, o = MUT) {
  return amBoden && Math.abs(lat - gate.lat) <= o.breite / 2;
}
