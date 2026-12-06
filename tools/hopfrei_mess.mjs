#!/usr/bin/env node
// tools/hopfrei_mess.mjs – Was passiert, wenn der Spieler dort hüpft, wo der Hüpfer bis 06.12.2026 gesperrt war?
// (Wunsch „Sprung immer freischalten“: HOP.frei, src/physics/extras.js; alte Regel per ?hopfrei=0.)
// Je Strecke eine Vergleichsrunde mit dem Autopiloten als Spieler (Stufe Mittel); alle 0,1 s der Sperrgrund nach der ALTEN Regel
// (hopBlock(idx, true): lock = Looping/Röhre/Korkenzieher/Schanze oder Flug reicht hinein, tilt = Fahrbahn zu schräg,
// roof = Decke über der Flugbahn). Aus jedem gesperrten Abschnitt eine Probe in der Mitte: Rennen bis dorthin wiederholen,
// hüpfen, FENSTER s weiterfahren. Ergebnis je Probe: Hüpfer ausgelöst, Crashs (mit Zeitstrafe), Resets, Fortschritt gegen die
// Vergleichsrunde im selben Zeitfenster.
// Aufruf (Repo-Wurzel): nice -n 10 node --max-old-space-size=700 tools/hopfrei_mess.mjs [--je 3] [--fenster 8] [--json datei]
import fs from 'node:fs';
import { demoLayout, galleryLayout, galleryGelLayout } from '../src/track/generator.js';
import { prepare } from '../src/track/verify.js';
import { Race } from '../src/game/race.js';
import { parseTrk } from '../src/track/trk.js';
import { trkToLayout } from '../src/track/trkimport.js';
import { SHOWCASE, showcaseBytes } from '../src/track/showcase.js';
import { HOP } from '../src/physics/extras.js';

const argv = process.argv.slice(2);
const val = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const JE = +val('--je', 3), FENSTER = +val('--fenster', 8), DT = 1 / 120, TAKT = 12;   // TAKT Schritte = 0,1 s
if (!HOP.frei) { console.log('HOP.frei ist aus – nichts zu messen'); process.exit(1); }

const strecken = [['demo', () => demoLayout()], ['galerie', () => galleryLayout()], ['galerie-gelände', () => galleryGelLayout()]];
for (const sc of SHOWCASE.slice(0, 2)) strecken.push(['beispiel ' + sc.id, () => trkToLayout(parseTrk(showcaseBytes(sc.id), sc.id)).layout]);

function rennen(env) {
  const race = new Race(env, { assist: 'medium', countdown: 0.05 });
  const schritt = () => { const o = race.ap.control(race.car); race.step(DT, { steer: o.steer, throttle: o.throttle, brake: o.brake }); };
  return { race, schritt };
}
const zahl = (race, typ) => race.events.filter((e) => e.type === typ).length;
const stueck = (env, idx) => { const L = env.track.line, pc = env.track.pieces[L.piece[idx]]; return (pc && (pc.type || pc.kind)) || '?'; };
// Bahnmeter fortlaufend über Runden
const weg = (race, env) => { const L = env.track.line; return race.tracker.lap * L.total + L.s[race.tracker.idx]; };

const zeilen = [];
for (const [name, bau] of strecken) {
  let env;
  try { env = prepare(bau(), { treeCount: 0 }); } catch (e) { console.log(`${name}: nicht ladbar (${String(e.message).slice(0, 80)})`); continue; }
  // Vergleichsrunde
  const B = rennen(env), spur = [];
  for (let n = 0; n < 200 * 120 && B.race.state !== 'finished'; n++) {
    B.schritt();
    if (n % TAKT === 0 && B.race.state === 'running') spur.push({ n, idx: B.race.tracker.idx, weg: weg(B.race, env), grund: B.race.hopBlock(B.race.tracker.idx, true), crash: zahl(B.race, 'crash') });
  }
  const wegBei = (n) => { let p = spur[0]; for (const q of spur) { if (q.n > n) break; p = q; } return p ? p.weg : 0; };
  // gesperrte Abschnitte nach der alten Regel
  const abschn = [];
  for (let i = 0; i < spur.length; i++) {
    const g = spur[i].grund;
    if (g !== 'lock' && g !== 'tilt' && g !== 'roof') continue;
    let j = i; while (j + 1 < spur.length && spur[j + 1].grund === g) j++;
    const m = spur[(i + j) >> 1];
    abschn.push({ grund: g, n: m.n, idx: m.idx, dauer: (j - i + 1) / 10, art: stueck(env, m.idx) });
    i = j;
  }
  const gesperrt = spur.filter((p) => p.grund === 'lock' || p.grund === 'tilt' || p.grund === 'roof').length;
  console.log(`\n== ${name}: Runde ${(spur.length / 10).toFixed(0)} s, davon nach alter Regel gesperrt ${(gesperrt / 10).toFixed(0)} s (${Math.round(100 * gesperrt / Math.max(1, spur.length))} %), ${abschn.length} Abschnitte, Crashs der Vergleichsrunde ${zahl(B.race, 'crash')}`);
  const genommen = {};
  for (const A of abschn) {
    const k = A.grund + '@' + A.art;
    if ((genommen[k] = (genommen[k] || 0) + 1) > JE) continue;
    const R = rennen(env);
    for (let n = 0; n <= A.n; n++) R.schritt();
    const v = R.race.car.fwdSpeed(), c0 = zahl(R.race, 'crash'), r0 = zahl(R.race, 'reset'), h0 = zahl(R.race, 'hop'), w0 = weg(R.race, env);
    const frei = R.race.hopBlock(R.race.tracker.idx);   // neue Regel: null erwartet (oder air/cool/wait)
    R.race.requestHop();
    for (let n = 0; n < FENSTER * 120 && R.race.state !== 'finished'; n++) R.schritt();
    const z = { strecke: name, grund: A.grund, art: A.art, kmh: Math.round(v * 3.6), neu: frei, gehuepft: zahl(R.race, 'hop') - h0, crash: zahl(R.race, 'crash') - c0, reset: zahl(R.race, 'reset') - r0,
      weg: Math.round(weg(R.race, env) - w0), wegOhne: Math.round(wegBei(A.n + FENSTER * 120) - wegBei(A.n)), zustand: R.race.state };
    zeilen.push(z);
    console.log(`  ${z.grund.padEnd(4)} @ ${z.art.padEnd(12)} ${String(z.kmh).padStart(3)} km/h  gehüpft ${z.gehuepft}  Crash ${z.crash}  Reset ${z.reset}  Weg ${z.weg} m (ohne Hüpfer ${z.wegOhne} m)${z.neu ? '  [neue Regel: ' + z.neu + ']' : ''}`);
  }
}
// Zusammenfassung je Grund@Baustein
const grp = {};
for (const z of zeilen) { const k = z.grund + ' @ ' + z.art; const g = (grp[k] = grp[k] || { n: 0, gehuepft: 0, crash: 0, verlust: 0 }); g.n++; g.gehuepft += z.gehuepft ? 1 : 0; g.crash += z.crash ? 1 : 0; g.verlust += z.wegOhne - z.weg; }
console.log('\n== Zusammenfassung (Proben, davon gehüpft, davon mit Crash, mittlerer Wegverlust in ' + FENSTER + ' s)');
for (const [k, g] of Object.entries(grp).sort()) console.log(`  ${k.padEnd(22)} ${g.n}  ${g.gehuepft}  ${g.crash}  ${Math.round(g.verlust / g.n)} m`);
const ges = zeilen.filter((z) => z.gehuepft);
console.log(`\nGesamt: ${zeilen.length} Proben, gehüpft ${ges.length}, mit Crash ${ges.filter((z) => z.crash).length}`);
if (val('--json')) fs.writeFileSync(val('--json'), JSON.stringify({ je: JE, fenster: FENSTER, zeilen, gruppen: grp }, null, 1) + '\n');
