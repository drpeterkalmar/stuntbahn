// A5 – Räumzonen prüfen (Node, kein Browser). Aufruf im Repo-Wurzelverzeichnis:
//   node --max-old-space-size=900 notes/A5_verify.mjs            → Chunks 44–48 mit Aufschlüsselung je Objektart
//   node --max-old-space-size=900 notes/A5_verify.mjs --all      → zusätzlich alle 67 Chunks per Hash vergleichen (~15 min)
// Baut zwei Varianten des ws-Skripts in os.tmpdir() (Repo bleibt unberührt):
//   base = ref/ws.min.js + ws-Patches aus src/patches.mjs (ohne A5*) + src/stunt_ws.js
//   a5   = dasselbe + Patches aus notes/A5_patches.json + FFclr-Quelltext (falls stunt_ws.js ihn noch nicht enthält)
// Prüft: Anker-Zählung, Syntax, Laden ohne FFclr-Aufruf, Chunks ohne Fehler/NaN, Verluste je Objektart in 44–48,
// alle übrigen Chunks bit-gleich (Vertex- und Index-Hash), Leitplanken/Leitpfosten unverändert, Lichtpunkte.
import fs from 'fs'; import vm from 'vm'; import os from 'os'; import path from 'path'; import crypto from 'crypto';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const { patches } = await import(path.join(root, 'src/patches.mjs'));
const A5 = JSON.parse(rd('notes/A5_patches.json'));
const ref = rd('ref/ws.min.js'), stunt = rd('src/stunt_ws.js');
const count = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
let fail = 0; const err = m => { console.error('FEHLER: ' + m); fail++; };
function apply(txt, list) { for (const p of list) { const w = p.count || 1; if (count(ref, p.find) !== w || count(txt, p.find) !== w) { err(`${p.id}: Anker ${count(txt, p.find)}x (ref ${count(ref, p.find)}x), erwartet ${w}`); continue; } txt = txt.split(p.find).join(p.replace); } return txt; }
const wsP = patches.filter(p => p.file === 'ws' && !/^A5/.test(p.id));
const base = apply(ref, wsP) + '\n;' + stunt;
const a5 = apply(apply(ref, wsP), A5.patches) + '\n;' + stunt + (/function FFclr\(/.test(stunt) ? '' : '\n;' + A5.FFclr);
const tmp = os.tmpdir(); fs.writeFileSync(path.join(tmp, 'a5_verify_base.js'), base); fs.writeFileSync(path.join(tmp, 'a5_verify_a5.js'), a5);
for (const [n, s] of [['base', base], ['a5', a5]]) try { new vm.Script(s, { filename: n }); } catch (e) { err(`Syntax ${n}: ${e.message}`); }
if (fail) process.exit(1);
console.log(`ws-Patches: ${wsP.map(p => p.id).join(',')} + A5: ${A5.patches.map(p => p.id).join(',')}; Skripte in ${tmp}`);
const all = process.argv.includes('--all'), Z = [5460, 5650].map(a => ({ a, l: a == 5460 ? 44 : 84 }));
const inZ = (s, lat, m) => Z.some(S => s >= S.a - m && s <= S.a + S.l + m && Math.abs(lat) <= 30);
const H = a => crypto.createHash('md5').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16);
function run(src, chunks, attr) {
  const probe = 'var FFprobe=[];' + src.replace('function FFclr(s, lat, m) {', 'function FFclr(s, lat, m) {FFprobe.length<9&&FFprobe.push(typeof FFS);');
  const ctx = { console }; vm.createContext(ctx);
  vm.runInContext(probe + '\n;this.__g={Qn:Qn,Wa:Wa,ga:ga,nearest:nearest,atLoad:FFprobe.slice()};', ctx);
  const G = ctx.__g, out = { atLoad: G.atLoad, chunks: {} };
  // Zuordnung: oberste Platzierungsaufrufe je Objektart (Modellname bzw. tree-Typ), Schwerpunkt → s/lat
  let rec = null, SB = null, VB = null, depth = 0, tag = '', rev = new Map();
  const key = m => { if (!rev.has(m)) { rev = new Map(); for (const k in G.ga) rev.set(G.ga[k], k); } return (rev.get(m) || '?').replace(/[0-9.,_\-]+$/, ''); };
  const Pr = ctx.pr; ctx.pr = function (st) { const o = new Pr(st); if (rec && !SB && st === 12) SB = o; else if (rec && !VB && st === 11) VB = o; return o; }; ctx.pr.prototype = Pr.prototype;
  for (const nm of ['put', 'wr', 'tree', 'Vr', 'Gr', 'Hr', 'Qr', 'Zr', 'Sr', 'qa', 'Ar', 'box', 'Fa', 'Tr', '$n', 'Yr', 'In', 'wn', 'ue', 'ea']) {
    const f = ctx[nm]; ctx[nm] = function () {
      if (depth || !rec) { depth++; try { return f.apply(this, arguments); } finally { depth--; } }
      const b0 = [SB.vc, SB.ix.length], c0 = [VB.vc, VB.ix.length]; let r; depth++; try { r = f.apply(this, arguments); } finally { depth--; }
      const sv = SB.vc - b0[0], vv = VB.vc - c0[0]; if (!sv && !vv && SB.ix.length === b0[1] && VB.ix.length === c0[1]) return r;
      const k = (tag ? tag + '/' : '') + nm + (nm == 'put' || nm == 'wr' ? ':' + key(arguments[1]) : nm == 'tree' ? ':' + arguments[5] : '');
      const B = sv ? SB : VB, v0 = sv ? b0[0] : c0[0]; let x = 0, z = 0; for (let i = v0; i < B.vc; i++) { x += B.a[i * B.st]; z += B.a[i * B.st + 2]; }
      const n = G.nearest(x / (B.vc - v0), z / (B.vc - v0)), o = rec[k] || (rec[k] = { n: 0, sv: 0, vv: 0, zn: 0 });
      o.n++; o.sv += sv; o.vv += vv; if (inZ(n[0], n[1], /pole|qa/.test(k) ? 45 : 12)) o.zn++; return r;
    };
  }
  const J = ctx.Jn; ctx.Jn = function () { const o = tag; tag = 'Jn'; try { return J.apply(this, arguments); } finally { tag = o; } };
  if (ctx.FFX && ctx.FFX.chunk) { const F = ctx.FFX.chunk; ctx.FFX.chunk = function () { const o = tag; tag = 'FFX'; try { return F.apply(this, arguments); } finally { tag = o; } }; }
  for (const c of chunks) {
    rec = attr.includes(c) ? {} : null; SB = VB = null;
    let r, e = null; try { r = G.Qn(c); } catch (x) { e = String(x && x.stack || x).slice(0, 300); }
    const o = { err: e, cat: attr.includes(c) ? rec : null }; rec = null;
    if (r) for (const [nm, B] of [['B', r.B], ['V', r.V]]) { const a = B.a.subarray(0, B.n); let nan = 0; for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) nan++; o[nm] = { v: B.n / B.st, t: B.ix.length / 3, nan, h: H(a) + H(B.ix.subarray ? B.ix : Uint32Array.from(B.ix)) }; }
    out.chunks[c] = o; process.stderr.write('.');
  }
  const L = G.Wa(); out.glows = L.length; out.glowsZ = L.filter(g => { const n = G.nearest(g[0], g[2]); return inZ(n[0], n[1], 12); }).length;
  return out;
}
const attr = [44, 45, 46, 47, 48], chunks = all ? [...Array(67).keys()] : attr;
const t0 = Date.now(), RB = run(base, chunks, attr), RA = run(a5, chunks, attr);
console.log(`\n${chunks.length} Chunks je Variante in ${((Date.now() - t0) / 1000).toFixed(0)} s; FFclr-Aufrufe beim Laden: ${JSON.stringify(RA.atLoad)}`);
const CL = k => /pole/.test(k) ? 'Strommasten' : /^qa$/.test(k) ? 'Leitungen (Drähte)' : /guardrail|railEnd/.test(k) ? 'Leitplanken (bleiben)' : /reflector/.test(k) ? 'Leitpfosten (bleiben)' : /^tree:(1|14|15|16|18)$/.test(k) ? 'Bäume (Nadel/tot)' : /^tree:(4|9)$|^Gr$|Hr$/.test(k) ? 'Gras' : /^tree:/.test(k) ? 'Büsche/Blumen' : /Vr$/.test(k) ? 'Felsen' : /\$n$/.test(k) ? 'Bodendecals $n (bleiben)' : /^(put|wr|box):/.test(k) || k == 'box' ? 'Ja-Objekte (Gebäude, Deko, Schilder …)' : 'sonstiges';
let other = 0;
for (const c of chunks) {
  const a = RB.chunks[c], b = RA.chunks[c];
  if (a.err || b.err) { err(`Chunk ${c}: ${a.err || b.err}`); continue; }
  if (a.B.nan + a.V.nan + b.B.nan + b.V.nan) err(`Chunk ${c}: NaN`);
  const same = a.B.h === b.B.h && a.V.h === b.V.h;
  if (!attr.includes(c)) { if (!same) err(`Chunk ${c} außerhalb der Zonen verändert`); else other++; continue; }
  console.log(`Chunk ${c} (s ${120 * c}–${120 * c + 120}): Statik ${a.B.v}→${b.B.v} V (${b.B.v - a.B.v}), ${a.B.t}→${b.B.t} D; Vegetation ${a.V.v}→${b.V.v} V (${b.V.v - a.V.v}), ${a.V.t}→${b.V.t} D; ${same ? 'bit-gleich' : 'verändert'}`);
  const agg = {};
  for (const k of new Set([...Object.keys(a.cat), ...Object.keys(b.cat)])) {
    const x = a.cat[k] || { n: 0, sv: 0, vv: 0, zn: 0 }, y = b.cat[k] || { n: 0, sv: 0, vv: 0, zn: 0 }, g = agg[CL(k)] || (agg[CL(k)] = { n: 0, sv: 0, vv: 0, zb: 0, za: 0, nb: 0 });
    g.n += y.n - x.n; g.sv += y.sv - x.sv; g.vv += y.vv - x.vv; g.zb += x.zn; g.za += y.zn; g.nb += x.n;
  }
  for (const [k, g] of Object.entries(agg)) if (g.n || g.sv || g.vv || /bleiben/.test(k) && g.zb) console.log(`   ${k.padEnd(40)} Objekte ${String(g.n).padStart(6)}  Statik ${String(g.sv).padStart(7)} V  Veg ${String(g.vv).padStart(7)} V   (in Zone vorher ${g.zb}, nachher ${g.za})`);
}
if (all) console.log(`übrige Chunks bit-gleich: ${other} von ${chunks.length - attr.length}`);
console.log(`Lichtpunkte (Job glows): ${RB.glows} → ${RA.glows}, in den Zonen ${RB.glowsZ} → ${RA.glowsZ}`);
if (RA.atLoad.length) err('FFclr wurde schon beim Laden aufgerufen');
console.log(fail ? `${fail} Fehler` : 'ok'); process.exit(fail ? 1 : 0);
