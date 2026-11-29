// Spielspaß n2 (Idee D3/M3 aus BERICHT_spielspass-stuntbahn-n1.md): optionales Rundenziel „Ohne Crash“ – zweite Art zu
// verlieren. Start: „⭐ Ziel: ohne Crash ins Ziel“; der erste Crash oder ↺ Reset nimmt den Stern (Hinweis im HUD), im Ziel
// zeigt die Ergebniskarte ⭐ geschafft / ☆ verpasst. Gesammelte Sterne je Strecke unter eigenem Speicher-Schlüssel
// (stuntbahn.v1.sterne) – Bestzeiten/Einstellungen bleiben unverändert, keine Migration nötig. ?stern=0 = wie 0.21.1.
const Q = globalThis.location ? new URLSearchParams(globalThis.location.search) : new URLSearchParams();
export const STERN = { an: Q.get('stern') !== '0' };
const SK = 'stuntbahn.v1.sterne';

export function sterneLaden(ls = globalThis.localStorage) {
  try { const d = JSON.parse((ls && ls.getItem(SK)) || '{}'); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; }
}
// Stern für Strecke key + Fahrhilfe merken; Rückgabe { neu, gesamt }
export function sternMerken(key, assist, ls = globalThis.localStorage) {
  const d = sterneLaden(ls), k = key + '|' + assist, neu = !d[k];
  d[k] = 1;
  try { if (ls) ls.setItem(SK, JSON.stringify(d)); } catch { /* voll */ }
  return { neu, gesamt: Object.keys(d).length };
}
