// Spielspaß n2 (28.11.2026): „Ohne Crash“-Stern (game/stern.js), Mut-Tor (game/mut.js, Standard aus), Verschönerungs-Regler
// (gfx/schmuck.js). Aufruf: node tests/node/test_spass_n2.mjs
import { generate } from '../../src/track/generator.js';
import { verifySync } from '../../src/track/verify.js';
import { Race } from '../../src/game/race.js';
import { MUT, placeMut, latAt, mutTreffer } from '../../src/game/mut.js';
import { STERN, sterneLaden, sternMerken } from '../../src/game/stern.js';
import { SCH, DEKO2 } from '../../src/gfx/schmuck.js';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) bad++; };

// ---------- Schalter (ohne URL: Stern an, Mut-Tor aus, Verschönerungen an) ----------
ok(STERN.an === true, 'Stern standardmäßig an');
ok(MUT.an === false, 'Mut-Tor standardmäßig aus (?mut=1)');
ok(DEKO2 && Object.values(SCH).every(Boolean), 'alle Verschönerungen ohne URL an');

// ---------- Stern ----------
const v = verifySync(generate(4711, 2)); v.env.meta = { diff: 2, key: '4711-2' };
const r = new Race(v.env, { assist: 'medium', countdown: 0 });
ok(r.sternZiel && r.sternOk, 'Rennen mit meta: Stern-Ziel aktiv');
ok(new Race(v.env, { autopilot: true }).sternZiel === false, 'Autopilot-Fahrt: kein Stern-Ziel');
r.state = 'running'; r.car.setCrash('Test'); r.onCrash();
const ev = r.events.filter((e) => e.type === 'sternweg');
ok(!r.sternOk && ev.length === 1 && ev[0].why === 'crash', 'erster Crash nimmt den Stern (ein Ereignis)');
r.onCrash();
ok(r.events.filter((e) => e.type === 'sternweg').length === 1, 'zweiter Crash: kein weiteres Ereignis');
const r2 = new Race(v.env, { assist: 'medium', countdown: 0 }); r2.state = 'running'; r2.requestReset();
ok(!r2.sternOk, '↺ Reset nimmt den Stern');
// Node-Werkzeuge ohne meta: unverändert (kein Ziel)
const v0 = verifySync(generate(4711, 2));
ok(!new Race(v0.env, {}).sternZiel, 'ohne meta (Werkzeuge/Tests): kein Stern-Ziel');
// Speicher: eigener Schlüssel, alte Daten unberührt
const mem = { d: { 'stuntbahn.v1': '{"best":{"x":1}}' }, getItem(k) { return this.d[k] ?? null; }, setItem(k, x) { this.d[k] = x; } };
ok(sternMerken('4711-2', 'medium', mem).neu === true, 'erster Stern neu');
ok(sternMerken('4711-2', 'medium', mem).neu === false && sternMerken('4711-2', 'original', mem).gesamt === 2, 'je Strecke und Fahrhilfe einmal');
ok(mem.d['stuntbahn.v1'] === '{"best":{"x":1}}' && Object.keys(sterneLaden(mem)).length === 2, 'Bestzeiten-Speicher unverändert');
mem.d['stuntbahn.v1.sterne'] = 'kaputt';
ok(JSON.stringify(sterneLaden(mem)) === '{}', 'kaputter Stern-Speicher → leer, kein Fehler');

// ---------- Mut-Tor ----------
const vm = verifySync(generate(7932, 2)); vm.env.meta = { diff: 2 };
const rm = new Race(vm.env, { mut: true });
const L = vm.env.track.line, I = vm.env.ideal;
ok(rm.gates.length >= 1, `Tore gesetzt (${rm.gates.length})`);
ok(rm.gates.every((G) => Math.abs(I.off[G.idx] - G.lat) >= MUT.abstand && G.lat > L.lo[G.idx] && G.lat < L.hi[G.idx]), 'Tore auf der Fahrbahn, ≥ abstand neben der Ideallinie');
ok(new Race(vm.env, {}).gates.length === 0, 'ohne ?mut=1: keine Tore');
ok(new Race(v0.env, { mut: undefined }).gates.length === 0, 'ohne meta: keine Tore');
const G = rm.gates[0];
ok(mutTreffer(G, G.lat + MUT.breite / 2 - 0.01, true) && !mutTreffer(G, G.lat + MUT.breite / 2 + 0.01, true) && !mutTreffer(G, G.lat, false), 'Treffer nur in der Torbreite und am Boden');
ok(Math.abs(latAt(L, 5, L.px[5] + L.bx[5] * 2, L.py[5] + L.by[5] * 2, L.pz[5] + L.bz[5] * 2) - 2) < 1e-6, 'latAt = Seitenversatz');
// Durchfahrt: Belohnung genau einmal je Runde, Autopilot-Linie trifft nie
rm.state = 'running'; rm.charges.nitro = 0; rm.cd.nitro = 20;
rm.place(G.idx - 20); rm.checkMut(G.idx - 20);
const c = rm.car; c.pos.x = L.px[G.idx] + L.bx[G.idx] * G.lat; c.pos.y = L.py[G.idx] + 0.3; c.pos.z = L.pz[G.idx] + L.bz[G.idx] * G.lat; c.onGround = 4;
rm.checkMut(G.idx + 1);
ok(rm.muts === 1 && rm.charges.nitro === 1 && rm.lb && rm.lb.mut, 'Tor getroffen: Nitro bereit + Mut-Schub');
rm.checkMut(G.idx - 5); rm.checkMut(G.idx + 1);
ok(rm.muts === 1, 'Zurück vor das Tor: keine zweite Belohnung in derselben Runde');
ok(!placeMut(L, I, () => false).some((g) => Math.abs(I.off[g.idx] - g.lat) <= MUT.breite / 2), 'Ideallinie liegt nie im Tor');

console.log(bad ? `${bad} FAIL` : 'alle OK');
process.exit(bad ? 1 : 0);
