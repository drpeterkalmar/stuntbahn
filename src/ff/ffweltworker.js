// Worker der Etappe S3: rechnet aus dem Rezept der geladenen klassik-Strecke (env.layout) die Welt für den F&F-Zeichner.
// Start: src/ff/ffmodus.js – new Worker(new URL('./ffweltworker.js' + location.search, import.meta.url), { type: 'module' });
// die Adresse trägt die Schalter der Seite mit, weil src/track sie liest (z. B. look, wiese) – wie beim Prüf-Worker.
// Nachrichten: rein {gen, layout, art, rand, fehler?}; raus {gen, typ: 'fortschritt', anteil, text} | {gen, typ: 'fertig', welt, info,
// fehler} (Zahlenfelder als Transfer) | {gen, typ: 'fehler', text}. Ein überholter Auftrag wird nicht abgebrochen, sondern der
// ganze Worker beendet (ffmodus.js terminate) – so staut sich nichts.
import { weltAusLayout, puffer } from './ffweltbau.js';
import { spurGitter } from './ffeffekte.js';

self.onmessage = (e) => {
  const d = e.data || {};
  const gen = d.gen;
  try {
    if (d.fehler === 'umrechnung') throw new Error('Test-Hebel fffehler=umrechnung');
    const R = weltAusLayout(d.layout, { art: d.art, rand: d.rand, fortschritt: (anteil, text) => self.postMessage({ gen, typ: 'fortschritt', anteil, text }) });
    // S4b: Raster der Flächen, die die Spur-Textur des Zeichners lesen (bleibt bei klassik, die Welt geht weiter an die Seite)
    const t0 = performance.now(), gitter = spurGitter(R.welt);
    gitter.ms = Math.round(performance.now() - t0);
    self.postMessage({ gen, typ: 'fertig', welt: R.welt, info: R.info, fehler: R.fehler, gitter }, puffer(R.welt, puffer(gitter)));
  } catch (x) {
    self.postMessage({ gen, typ: 'fehler', text: String((x && x.stack) || x).slice(0, 600) });
  }
};
