// Wetter und Tageszeit in der neuen Grafik (2.4.0) – rein rechnend (Node-testbar: tests/node/test_fflook.mjs).
// Der F&F-Zeichner bringt 13 fertige Stimmungen mit (LOOKS, umschaltbar im laufenden Bild über FFR.setLook). klassik hat
// Wetter (track/wetter.js), Tageszeit (track/zeit.js) und Landschaft (track/themes.js); hier steht nur die Zuordnung.
// Nur Optik: Physik, Grip, Strecke und Bestzeit-Schlüssel hängen nicht daran (wie in der alten Grafik).
export const LOOK = {
  NACH_REGEN: 0, SOMMERTAG: 1, SONNENUNTERGANG: 2, NACHT: 3, REGEN: 4, WINTER: 5, NEBEL: 6, SCHNEESTURM: 7,
  SONNENREGEN: 8, REGENNACHT: 9, GEWITTER: 10, WINTERMORGEN: 11, SCHNEENACHT: 12,
};
const TAFEL = {
  klar: { tag: LOOK.SOMMERTAG, abend: LOOK.SONNENUNTERGANG, nacht: LOOK.NACHT },
  regen: { tag: LOOK.REGEN, abend: LOOK.SONNENREGEN, nacht: LOOK.REGENNACHT },
  schnee: { tag: LOOK.WINTER, abend: LOOK.WINTERMORGEN, nacht: LOOK.SCHNEENACHT },
};

/** F&F-Stimmung für Wetter, Tageszeit und Landschaft; Unbekanntes = Sommertag. Die Landschaft „Winter“ liegt immer im
 *  Schnee, auch bei klarem Wetter (wie in der alten Grafik). */
export function lookFuer(wetter, zeit, thema) {
  const w = thema === 'winter' && wetter !== 'regen' ? 'schnee' : wetter;
  const Z = TAFEL[w] || TAFEL.klar;
  return Z[zeit] ?? Z.tag;
}

/** Stärke der Lampen am Streckenrand (Masten, Tribünen): nachts voll, abends schwach, tagsüber 0 = aus */
export function lampenAn(look) {
  if (look === LOOK.NACHT || look === LOOK.REGENNACHT || look === LOOK.SCHNEENACHT) return 0.55;
  return look === LOOK.SONNENUNTERGANG || look === LOOK.SONNENREGEN || look === LOOK.WINTERMORGEN ? 0.25 : 0;
}
