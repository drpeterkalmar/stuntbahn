// Bedienoberfläche (DOM): Laden, Menü, HUD, Touch-Steuerung, Pause, Ergebnis, Replay, Kino-Replay, Credits.
import { SCH } from '../gfx/schmuck.js';
import { VERSION } from '../build.js';
import { sternMerken } from '../game/stern.js';
import { fmtTime, daySeed } from '../core/util.js';
import { ASSISTS, PENALTY, RESET_GAP, BRAKE_HELP_MODES, FAHRSTILE, FAHRSTIL_URL } from '../game/race.js';
import { DIFFS } from '../track/generator.js';
import { PAINTS } from '../gfx/carmesh.js';
import { PIECES } from '../track/pieces.js';
import { LINE_LEVELS } from '../gfx/lineviz.js';
import { NITRO, COOLDOWN, HOP } from '../physics/extras.js';
import { ARCADE } from '../physics/arcade.js';
import { stuntText } from '../game/stunts.js';
import { LOHN, fmtDelta, sectorDeltas } from '../game/lohn.js';
import { BLUR_LEVELS } from '../gfx/post.js';
import { parseTrk } from '../track/trk.js';
import { trkToLayout } from '../track/trkimport.js';
import { drawMinimap, drawLayoutMap } from './minimap.js';
import { clipMime, shareClip } from './cliprec.js';
import { SAM_STUNTS, SAM_DIFF, SAM_SORTS, DEFAULT_VIEW, filterSort, lengthClass } from '../game/sammlung.js';
import { HORIZONS } from '../track/trk.js';
import { THEMES, THEME_IDS, themeAuto } from '../track/themes.js';
import { WETTER, WETTER_IDS, wetterAuto } from '../track/wetter.js';
import { ZEIT, ZEIT_IDS, zeitAuto } from '../track/zeit.js';
import { showKmhMs, showKmh } from '../core/showspeed.js';
import { GView } from './gmeter.js';
import { G_ON } from '../core/gforce.js';
import { STAERKEN, GEGNER_ANZAHLEN, gegnerOptionen } from '../ai/gegner.js';   // n34 KI-Gegner
import { STARTPLAETZE } from '../game/rennfeld.js';
import { SCHADEN_MODI, schadenModus } from '../physics/schaden.js';   // n34-Nachtrag
import { actionStufe } from '../game/action.js';   // n36 Action-Momente
import { n40OptionenHtml, zieljubelArt, fanOhren } from './n40optionen.js';   // n40 Zuschauer/Zieljubel
// 2.0: läuft die Seite im F&F-Zeichner (?ff=1, src/ff/ffmodus.js)? Nur für den Menü-Knopf und den Verweis unter dem Schriftzug.
const FF_MODUS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ff') === '1';
const ACTION_URL = typeof location !== 'undefined' && new URLSearchParams(location.search).has('action');

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const ICON = { loop: '➰', jump: '🛫', tube: '🕳️', bank: '↪️', crest: '⛰️', bumps: '〰️', chicane: '🔀', bridge: '🌉',
  // n33: Zickzack-Barriere, Röhre mit Wand
  zigzag: '🚧', tube_wall: '🔄',
  // 3D-Teile (n19)
  spiral: '🌀', cliff: '🪂', cliff2: '🪂', wall: '🧱', waves: '🎢', slope3: '🎿', slope4: '🎿', tr_corklr: '🍥', tr_corkud: '🌀', tr_bankC: '↪️',
  // Gelände-Teile (n22)
  halfpipe: '🛹', gorge: '🏞️', kuppe: '🐪', tunnel: '🚇', tilt: '📐', serp: '〽️', drop: '🪂' };
const ICON_NAME = { gorge: 'Schluchtsprung', kuppe: 'Kuppe mit Luftphase', tunnel: 'Tunnel', tilt: 'Hang-Querfahrt', serp: 'Serpentine', drop: 'Plateau-Abfahrt', bridge: 'Brücke', zigzag: 'Zickzack-Barriere', tube_wall: 'Röhre mit Wand (über Kopf)' };
// Streckenarten (n22): flach (bis n18), Hochstraße (n19, „3D“), Gelände (Standard ab n22)
const MODES = [['flat', '▭', 'flach', 'Flache Strecken wie bis n18'], ['3d', '🏗️', 'Hochstraße', 'Hochstraßen-Ebenen, Brücken, Spiralen, Klippensprünge (n19)'], ['gel', '⛰️', 'Gelände', 'Strecke durch Hügel und Täler: Kuppen, Serpentinen, Hänge, Tunnel, Schluchtsprung']];
// Symbole für importierte Strecken (Elementart → Symbol, Name)
const TICON = { loop: ['➰', 'Looping'], corklr: ['🌀', 'Korkenzieher'], corkud: ['🌀', 'Wendel'], gap: ['🛫', 'Sprung'], pipe: ['🕳️', 'Röhre'], bankC: ['↪️', 'Steilkurve'], chicane: ['🔀', 'Schikane'], elev: ['🌉', 'Hochstraße'], tunnel: ['🚇', 'Tunnel'], hwy: ['🛣️', 'Autobahn'], slalom: ['🚧', 'Slalom'] };
// Höhenunterschied der Fahrbahn einer Gelände-Strecke (m)
function hDiff(env) { const L = env.track.line; let a = 1e9, b = -1e9; for (let i = 0; i < L.n; i++) if (!L.loop[i] && !L.air[i]) { a = Math.min(a, L.py[i]); b = Math.max(b, L.py[i]); } return b - a; }
// Menü (n28): Info-Zeile nur vor einem „·“ umbrechen (kein hängender Punkt, „Alpen“ nicht allein in der nächsten Zeile)
function nbParts(html) { return html.split(' · ').map((p, i) => `<span class="nb">${i ? '· ' : ''}${p}</span>`).join(' '); }
function stuntSummary(pieces) {
  const c = {};
  for (const p of pieces) { const k = p.kind === 'pobst' ? 'pipe' : p.kind === 'span' || p.kind === 'solid' ? 'elev' : p.kind; if (TICON[k]) c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).map(([k, n]) => `<span title="${TICON[k][1]}">${TICON[k][0]}${n > 1 ? '×' + n : ''}</span>`).join(' ');
}

export class UI {
  constructor(app, store) {
    this.app = app; this.store = store;
    this.root = $('#ui');
    this.a = {};
    this.screen = null;
    this.touchIds = new Map();
    document.body.dataset.tbsize = store.settings.tbsize || 'gross';
    this.build();
  }
  build() {
    this.root.innerHTML = `
      <div id="loading" class="screen show"><div class="logo">STUNT<b>BAHN</b></div><div class="bar"><i></i></div><p>Laden …</p></div>
      <div id="menu" class="screen"></div>
      <div id="actfx" aria-hidden="true"><b class="lb t"></b><b class="lb u"></b><i class="vig"></i><i class="lines"></i><i class="flash"></i></div>
      <div id="hud">
        <div class="tl"><div class="time">0:00,00</div><div class="pen"></div><div class="best"></div><div class="sp"></div><div class="dtm"><i></i></div><div class="gpos" aria-live="off"></div></div>
        <div id="stuntpop"></div>
        <div class="tc"><div class="cp"></div></div>
        <div class="hint2" aria-live="polite"></div>
        <div class="tr"><div class="rbs">
          <button class="rb line" data-a="linetoggle" aria-label="Ideallinie ein/aus" title="Ideallinie ein/aus (L)"><svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3bdc55"/><stop offset=".55" stop-color="#ffd21a"/><stop offset="1" stop-color="#ff4a2a"/></linearGradient></defs><path d="M4 21C6 13 18 15 20 3" fill="none" stroke="url(#lg)" stroke-width="3.2" stroke-linecap="round"/><path class="x" d="M4 4L20 20" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg></button>
          <button class="rb reset" data-a="reset" aria-label="Reset – zurück auf die Strecke" title="Reset: zurück auf die Strecke, +${PENALTY} s (T oder Backspace, Gamepad Y)"><b>↺</b><small>Reset</small></button>
          <button class="rb" data-a="cam" aria-label="Kamera wechseln" title="Kamera (C)">🎥</button>
          <button class="rb" data-a="pause" aria-label="Pause" title="Pause (Esc)">⏸</button>
          <button class="rb emo" data-a="onrufe" aria-label="Kurzruf an die Mitspieler" title="Kurzruf (Online)">💬</button>
        </div><div class="emobar" role="group" aria-label="Kurzrufe"></div><div class="assistTag"></div></div>
        <div id="rufe" aria-hidden="true"></div>
        <div class="speed"><b>0</b><span>km/h</span><i class="gear">1</i><i class="gf"></i></div>
        <div id="karte" role="button" aria-label="Minikarte – Tippen: groß/klein" title="Minikarte groß/klein (M)"></div>
        <button class="xb hop" data-x="hop" aria-label="Hüpfer" title="Hüpfer (Leertaste, Gamepad B)"><i>🦘</i><kbd>Leer</kbd></button>
        <button class="xb nitro" data-x="nitro" aria-label="Nitro" title="Nitro (Shift oder N, Gamepad RB)"><i>🔥</i><kbd>N</kbd></button>
      </div>
      <div id="boostfx"><i></i></div>
      <div id="wipe"></div>
      <div id="big"></div>
      <div id="toast"></div>
      <div id="touch">
        <div class="half l" data-t="L"><span>◀</span></div><div class="half r" data-t="R"><span>▶</span></div>
        <div class="pad left"><div class="tb" data-t="L">◀</div><div class="tb" data-t="R">▶</div></div>
        <div class="pad right"><div class="tb brake" data-t="B">BREMSE</div><div class="tb gas" data-t="G">GAS</div></div>
      </div>
      <div id="cpgear" aria-hidden="true"></div>
      <canvas id="gmeter" aria-hidden="true"></canvas>
      <div id="pause" class="screen"></div>
      <div id="result" class="screen"></div>
      <div id="replayui"><div class="rinfo"></div><div class="bar"><i></i></div><div class="btns"></div></div>
      <div id="cine" aria-label="Kino-Replay"><div class="lb top"></div><div class="lb bot"></div>
        <div class="ctag">🎬 Highlights</div><div class="cbar"><i></i></div>
        <canvas class="fanfg" aria-hidden="true"></canvas>
        <div class="cap" aria-live="polite"></div>
        <button class="cskip" data-a="cineskip" aria-label="Kino-Replay überspringen">Überspringen ⏭</button></div>
      <div id="zshow" aria-label="Zielshow"><div class="ztime"></div><div class="zsub"></div><div class="zhint">Antippen ⏭</div></div>
      <div id="sheet" class="screen"></div>
      <div id="drop"><div>📂 Strecken hier ablegen<small>.TRK, .RPL oder .ZIP</small></div></div>`;
    // Datei-Auswahl (Handy + Desktop); wird per Knopf im Nutzer-Klick geöffnet
    this.fileInput = h('input');
    this.fileInput.type = 'file'; this.fileInput.multiple = true; this.fileInput.accept = '.trk,.TRK,.rpl,.RPL,.zip,.ZIP,application/zip,application/octet-stream';
    this.fileInput.style.display = 'none';
    this.fileInput.addEventListener('change', () => { const f = [...this.fileInput.files]; this.fileInput.value = ''; if (f.length && this.a.importFiles) this.a.importFiles(f); });
    document.body.appendChild(this.fileInput);
    // Extras-Knöpfe: sofort beim Antippen (pointerdown), nicht erst beim Loslassen – auch mit der Maus
    this.root.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      e.preventDefault();
      if (b.dataset.x === 'hop' && this.a.hop) this.a.hop();
      if (b.dataset.x === 'nitro' && this.a.nitro) this.a.nitro();
      b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 160);
    });
    // Kino-Replay: ein neuer Tipp irgendwo überspringt (ein Finger, der noch vom Rennen liegt, löst kein pointerdown aus)
    $('#cine').addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      if (performance.now() - (this._cineT0 || 0) < 600) return;
      e.preventDefault();
      if (this.a.skipCine) this.a.skipCine();
    });
    // Zielshow (n27): ein neuer Tipp überspringt (frühestens ZIEL.tap s nach dem Ziel – ein liegender Finger zählt nicht)
    $('#zshow').addEventListener('pointerdown', (e) => {
      if (performance.now() - (this._zT0 || 0) < 350) return;
      e.preventDefault();
      if (this.a.skipShow) this.a.skipShow();
    });
    this.root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      e.preventDefault();
      this.action(b.dataset.a, b.dataset.v, b);
    });
    this.initTouch();
    this.noZoom();
    this.gview = new GView($('#gmeter'));
    // n39 Minikarte: Rahmen + Tippfläche im DOM, gezeichnet wird sie per WebGL darunter (gfx/minikarte.js)
    this.karte = { x: 0, y: 0, w: 0, h: 0, rad: 12 };
    this._karteDirty = true; this._karteAn = false; this.karteGrossOn = false;
    addEventListener('resize', () => { this._karteDirty = true; });
    $('#karte').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.karteGross(); });
  }
  // n39: Minikarte an/aus (je Bild aus main.js; DOM nur bei Wechsel anfassen, Lage nur nach Größenänderung neu messen)
  karteZeigen(an) {
    if (an && this._karteDirty) this.karteLayout();
    if (an !== this._karteAn) { this._karteAn = an; $('#karte').classList.toggle('on', an); }
  }
  karteGross() {
    this.karteGrossOn = this.karteObj ? this.karteObj.toggleGross() : !this.karteGrossOn;
    this.karteLayout();
  }
  // Lage: ≈ 25 % der kürzeren Seite (84–230 px), Ecke ohne Tasten und Tacho. Hochkant rechts oben unter den runden
  // Knöpfen (Platz bis zu den Tasten unten), quer oben links neben der Zeit (links unten liegt der Hüpfer, rechts der
  // Nitro über den Tasten). Groß: ≈ 2/3 der kürzeren Seite an derselben Ecke. Das HUD (DOM) liegt immer darüber.
  karteLayout() {
    this._karteDirty = false;
    const W = innerWidth, H = innerHeight, S = Math.min(W, H);
    const tl = $('#hud .tl').getBoundingClientRect(), tr = $('#hud .tr').getBoundingClientRect();
    if (!tr.width && !tl.width) { this._karteDirty = true; return; }   // HUD (noch) nicht sichtbar
    let w = Math.round(Math.max(84, Math.min(230, S * 0.25))), x, y;
    if (H > W) {
      y = Math.round(tr.bottom + 8);
      if (this.karteGrossOn) w = Math.round(Math.min(W - 24, S * 0.78, H * 0.5));
      x = Math.round(Math.min(W - 8, tr.right) - w);
    } else {
      x = Math.round(tl.left + Math.max(tl.width, 150) + 14);
      y = Math.round(Math.max(8, tl.top + 2));
      if (this.karteGrossOn) w = Math.round(Math.max(w, Math.min(S * 0.66, H - y - 12)));
    }
    this.karte = { x, y, w, h: w, rad: 12 };
    const e = $('#karte');
    e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = w + 'px'; e.style.height = w + 'px';
    e.classList.toggle('gross', this.karteGrossOn);
  }
  // iOS Safari ignoriert user-scalable=no (seit iOS 10): Zwei-Finger-Zoom (gesture*) und Doppeltipp-Zoom (dblclick)
  // abfangen. Bewusst KEIN preventDefault auf touchstart/touchend – das bräche Klicks und die Ton-Freischaltung;
  // zwei schnelle Taps auf eine Touch-Taste bleiben zwei Auslösungen (Tasten reagieren auf pointerdown).
  noZoom() {
    const stop = (e) => e.preventDefault();
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false });
    document.addEventListener('dblclick', stop, { passive: false });
  }
  bind(actions) { this.a = actions; }
  show(id) {
    for (const s of this.root.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id);
    this.screen = id;
    document.body.dataset.screen = id || 'none';
  }
  loading(p, text) {
    const L = $('#loading');
    if (p >= 1) { L.classList.remove('show'); return; }
    L.classList.add('show');
    $('#loading .bar i').style.width = Math.round(p * 100) + '%';
    if (text) $('#loading p').textContent = text;
  }
  fatal(e) {
    const L = $('#loading'); L.classList.add('show');
    $('#loading p').textContent = 'Fehler beim Start: ' + (e && e.message || e) + ' – bitte neu laden.';
  }
  toast(t, ms = 1400) {
    const T = $('#toast'); T.textContent = t; T.classList.add('show');
    clearTimeout(this._tt); this._tt = setTimeout(() => T.classList.remove('show'), ms);
  }
  big(t, cls = '', ms = 900) {
    const B = $('#big'); B.innerHTML = t; B.className = 'show ' + cls;
    clearTimeout(this._bt); this._bt = setTimeout(() => { B.className = ''; }, ms);
  }
  // Aufblitzen/Wisch-Überblendung beim Fahrbahn-Reset: an beim Crash, aus beim Versetzen
  wipe(on) {
    const W = $('#wipe'); W.style.opacity = ''; W.style.transition = ''; W.style.background = '';
    W.classList.toggle('in', !!on);
  }
  // Spielspaß n2 (gfx/schmuck.js): goldener Licht-Puls am Bildrand (Checkpoint), einmalige CSS-Animation
  schein(k) {
    let E = this._schein;
    if (!E) { E = this._schein = document.createElement('div'); E.id = 'schein'; document.body.appendChild(E); }
    E.className = ''; void E.offsetWidth; E.className = 'an ' + k;
  }
  flash() { this.wipe(true); clearTimeout(this._wt); this._wt = setTimeout(() => this.wipe(false), 90); }
  // Bestzeiten je Fahrhilfe (Mittel und Original; Leicht hat seit n15 keine) + Zeile mit der Liste der anderen
  // Extras-Einstellung; dazu (Menü) die letzte Leicht-Zeit. Die Zeilen „alte Physik“/„alte Welt“/„erste Physik“ sind
  // seit n21 weg (Bestzeiten einmalig gelöscht, keine Versions-Schachtelung mehr, store.js)
  bestsHtml(id) {
    const ks = Object.keys(ASSISTS).filter((k) => k !== 'easy');
    const now = ks.map((k) => { const b = this.store.bestFor(id, k); return `<span>${ASSISTS[k].icon} ${b ? fmtTime(b.time) : '–'}</span>`; }).join('');
    const row = (fn, label, title) => {
      const l = ks.map((k) => [k, fn(k)]).filter(([, b]) => b);
      return l.length ? `<span class="oldp" title="${title}">${label}: ${l.map(([k, b]) => ASSISTS[k].icon + ' ' + fmtTime(b.time)).join(' ')}</span>` : '';
    };
    const xOn = this.store.settings.extras;
    const old = row((k) => this.store.otherExtrasBestFor(id, k), xOn ? 'ohne Extras' : 'mit Extras', xOn ? 'Bestzeiten ohne Hüpfer & Nitro (eigene Liste, Option aus)' : 'Bestzeiten mit Hüpfer & Nitro (eigene Liste)');
    const last = this.store.timesFor(id)[0];
    const lastEasy = last ? `<span class="lastt" title="Leicht: keine Bestzeit, nur die letzte Zeit">${ASSISTS.easy.icon} zuletzt ${fmtTime(last.t)}</span>` : '';
    return { now, old, lastEasy };
  }
  // Leicht: Liste der letzten Zeiten (neueste zuerst, mit Datum); cur = gerade gefahrene (oberste) hervorheben
  timesHtml(list, cur) {
    if (!list || !list.length) return '';
    const day = (d) => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' : '';
    return `<div class="lbl">Deine letzten Zeiten hier</div><ol class="times">${list.map((e, i) => `<li class="${cur && i === 0 ? 'cur' : ''}"><b>${fmtTime(e.t)}</b><span>${day(e.d)}${e.pen ? ' · 💥 ' + e.pen + '×' : ''}${e.old ? ' · früher' : ''}</span></li>`).join('')}</ol>`;
  }
  // ---------- Menü ----------
  showMenu(env) {
    this.env = env;
    document.body.dataset.mode = 'menu';
    // n24: Mittel-Bestzeiten einmalig neu (neue Fahrphysik) – einmal Bescheid sagen
    const medNote = !!this.store.medNote;
    if (medNote) { this.store.medNote = 0; setTimeout(() => this.toast('🟡 Mittel fährt jetzt zahmer (neue Fahrphysik) – Mittel-Bestzeiten starten neu', 4500), 600); }
    // n26: nur, wenn es auf Zufallsstrecken Bestzeiten gab (nach dem Mittel-Hinweis, falls beide)
    const stuntNote = !!this.store.stuntNote;
    if (stuntNote) { this.store.stuntNote = 0; setTimeout(() => this.toast('🌀 Größere Stunts (Looping, Schanze, Röhre …) – Bestzeiten der Zufallsstrecken starten neu, Sammlung und .TRK bleiben', 5000), medNote ? 5200 : 600); }
    // n29: Röhre mit Buckel – nur, wenn es (noch) Bestzeiten auf Zufallsstrecken gab
    const tubeNote = !!this.store.tubeNote;
    if (tubeNote) { this.store.tubeNote = 0; setTimeout(() => this.toast('🕳️ Die Röhre hat jetzt einen Buckel in der Mitte – Bestzeiten der Zufallsstrecken starten neu, Sammlung und .TRK bleiben', 5000), 600 + (medNote ? 4600 : 0) + (stuntNote ? 5000 : 0)); }
    // n33: neue Hindernisse – einmal Bescheid sagen (neue Zufallsstrecken mit „h“ im Code, alte Codes und Bestzeiten bleiben)
    const arcNote = !!this.store.arcadeNote;
    if (arcNote) { this.store.arcadeNote = 0; setTimeout(() => this.toast('🤸 Neues Arcade-Fahrgefühl: Saltos und Schrauben in der Luft (Mittel: Gas/Bremse/Lenken antippen), Wände streifen statt Crash – Mittel- und Original-Bestzeiten starten neu', 6000), 600); }
    // n38: Stunts laden Nitro nach – Mittel-/Original-Bestzeiten einmalig neu (nur, wer schon gespielt hat)
    const lohnNote = !!this.store.lohnNote;
    if (lohnNote) { this.store.lohnNote = 0; setTimeout(() => this.toast('🔥 Stunts laden jetzt Nitro nach (Sprünge, Saltos, Loopings, Ketten) – Mittel- und Original-Bestzeiten starten neu', 6000), 600 + (arcNote ? 6200 : 0)); }
    if (this.store.hindNote) { const n42 = this.store.hindNote === 2; this.store.hindNote = 0; setTimeout(() => this.toast(n42 ? '🚧 Zufallsstrecken haben jetzt immer alle vorgesehenen Hindernisse – und manchmal Original-Teile wie Röhre, Autobahn, Lücken-Sprung, Korkenzieher. Neue Codes mit „p“, alte Codes und Bestzeiten bleiben' : '🚧 Neue Hindernisse: Zickzack-Barriere, Röhre mit Wand (über Kopf!), Spiralen-Hochstraße – neue Zufallsstrecken haben ein „h“ im Code, alte Codes und Bestzeiten bleiben', 5500), 600 + (medNote ? 4600 : 0) + (stuntNote ? 5000 : 0) + (tubeNote ? 5000 : 0) + (arcNote ? 6200 : 0) + (lohnNote ? 6200 : 0)); }
    const S = this.store.settings, m = env.meta, lay = env.layout;
    const stunts = {};
    for (const p of lay.pieces) { const t = p.g === 'gorge' ? 'gorge' : p.g === 'drop' ? 'drop' : { tr_bankC: 'bank', cliff2: 'cliff', slope4: 'slope3', tr_corkud: 'spiral', zigzag2: 'zigzag' }[p.type] || p.type; if (ICON[t] && (t !== 'straight')) stunts[t] = (stunts[t] || 0) + 1; }
    if (lay.pieces.some((p) => p.type === 'rampUp')) stunts.bridge = lay.pieces.filter((p) => p.type === 'bridge').length;
    if (m.crossings) stunts.bridge = m.crossings;   // 3D: Überführungen
    // Gelände (n22): Elemente aus dem Plan (Tunnel, Brücken entstehen auch von selbst) und den Stück-Markierungen
    if (m.gel && env.track.gel) {
      const pl = env.track.gel.plan.pieces, runs = (f) => pl.filter((q, k) => f(q) && !f(pl[(k - 1 + pl.length) % pl.length] || {})).length;
      const nt = runs((q) => q.tunnel), nb = runs((q) => q.bridge);
      if (nt) stunts.tunnel = nt; if (nb) stunts.bridge = nb;
      const nk = lay.pieces.filter((p) => p.g === 'kuppe').length; if (nk) stunts.kuppe = nk;
      const ntl = lay.pieces.filter((p, k) => p.tilt0 === 0 && p.tilt1).length; if (ntl) stunts.tilt = ntl;
      if (lay.gel && lay.gel.serp && lay.gel.serp.length) stunts.serp = lay.gel.serp.length;
      delete stunts.cliff;
    }
    const stuntTxt = Object.entries(stunts).map(([t, n]) => `<span title="${t === 'bridge' && m.d3 ? 'Überführung' : ICON_NAME[t] || (PIECES[t] ? PIECES[t].name : t)}">${ICON[t]}${n > 1 ? '×' + n : ''}</span>`).join(' ');
    const bests = this.bestsHtml(m.key);
    const today = daySeed();
    const isDay = m.seed === today && m.diff === 2 && !m.imported && !m.sam && (m.gel ? 'gel' : m.d3 ? '3d' : 'flat') === S.trackMode;
    const km = (env.ideal.total / 1000).toFixed(2);
    const metaLine = m.sam
      ? `⭐ Sammlung · ${SAM_DIFF[m.sam.d][0]} ${SAM_DIFF[m.sam.d][1]}${m.diffName ? ' · ' + m.diffName : ''} · ${(m.sam.m / 1000).toFixed(2).replace('.', ',')} km`
      : m.imported
      ? `📂 Importiert${m.diffName ? ' · ' + m.diffName : ''} · ${km} km${m.closed === false ? ' · offen' : ''}`
      : `Code <b>${m.key}</b> · ${m.diffName || ''} · ${km} km${m.d3 ? ` · 3D, ${m.levels} ${m.levels === 1 ? 'Ebene' : 'Ebenen'} hoch` : ''}${m.gel ? ` · <span title="Gelände-Strecke: Höhenunterschied der Fahrbahn">⛰️ ${Math.round(hDiff(env))} m</span>` : ''}`;
    const stuntsHtml = m.imported ? stuntSummary(lay.pieces) : stuntTxt;
    const apLine = m.apTime ? `<div class="tmeta">🤖 Autopilot-Referenz ${fmtTime(m.apTime)}${m.fixes ? ' · ' + m.fixes + '× entschärft' : ''}</div>`
      : m.apFail ? `<div class="tmeta">🤖 Probefahrt ohne Hilfen: ${m.apFail} – Fahrhilfe Leicht hilft</div>`
      : m.pruefung ? '<div class="tmeta">🤖 Autopilot prüft die Strecke …</div>' : '';   // n42: Prüfung läuft nebenher (Worker)
    $('#menu').innerHTML = `
      <div class="col left">
        <div class="logo">STUNT<b>BAHN</b></div><div class="ffcredit">Version ${VERSION}${FF_MODUS ? ' · Grafik: Fast &amp; Fable von Chris Benjaminsen · compo.tv/w/fast-fable' : ''}</div>
        <div class="card track">
          ${!m.imported && !m.sam && env.layout.pieces.length ? '<canvas class="tmap" width="320" height="320" aria-label="Streckenkarte"></canvas>' : ''}
          <div class="tname">${isDay || m.samDay ? '📅 Strecke des Tages<br>' : ''}${m.name || 'Strecke'}</div>
          <div class="tmeta">${nbParts(`${metaLine}${env.theme && THEMES[env.theme] ? ` · <span class="tthema" title="Landschaft${(this.store.settings.theme || 'auto') === 'auto' ? ' (passend)' : ''}">${THEMES[env.theme].icon} ${THEMES[env.theme].name}</span>` : ''}${env.wetter && env.wetter !== 'klar' && WETTER[env.wetter] ? ` · <span class="twetter" title="Wetter">${WETTER[env.wetter].icon} ${WETTER[env.wetter].name}</span>` : ''}${env.zeit && env.zeit !== 'tag' && ZEIT[env.zeit] ? ` · <span class="tzeit" title="Tageszeit">${ZEIT[env.zeit].icon} ${ZEIT[env.zeit].name}</span>` : ''}`)}</div>
          <div class="stunts">${stuntsHtml || 'ohne Stunts'}</div>
          ${apLine}
          <div class="bests">${bests.now}${S.assist === 'easy' ? bests.lastEasy : ''}<span class="bmode">${S.wreck ? '💥 mit Totalschaden' : '↺ Reset +' + PENALTY + ' s'}${S.extras ? ' · 🦘🔥 mit Extras' : ' · ohne Extras'}</span>${bests.old}</div>
        </div>
        <button class="big go" data-a="start">▶ Losfahren</button>
      </div>
      <div class="col right">
        <div class="lbl">Fahrhilfe</div>
        <div class="seg" data-g="assist">${Object.entries(ASSISTS).map(([k, A]) => `<button data-a="assist" data-v="${k}" class="${S.assist === k ? 'on' : ''}">${A.icon} ${A.name}</button>`).join('')}</div>
        <div class="hint mhint" data-a="hintmore">${this.assistHint(S.assist)}</div>
        <div class="row"><button data-a="gegnerwahl" class="themebtn gegnerbtn" title="Gegner: ${this.gegnerLabel()}" aria-label="Gegner: ${this.gegnerLabel()}">🏁 ${this.gegnerLabel()}</button>${this.onlineKnopf()}${this.ffKnopf()}</div>
        <div class="lbl">Neue Strecke</div>
        <div class="segrow"><div class="seg" data-g="diff">${[1, 2, 3].map((d) => `<button data-a="diff" data-v="${d}" class="${(S.diff || 2) === d ? 'on' : ''}">${DIFFS[d].name}</button>`).join('')}</div><div class="seg mode" data-g="mode">${MODES.map(([k, ic, nm, tt]) => `<button data-a="mode" data-v="${k}" class="${S.trackMode === k ? 'on' : ''}" aria-pressed="${S.trackMode === k}" aria-label="${nm}" title="${nm}: ${tt}">${ic}<span class="nm"> ${nm}</span></button>`).join('')}</div></div>
        <div class="row">
          <button data-a="random">🎲 Zufall</button>
          <button data-a="today">📅 Tages-Strecke</button>
          <button data-a="code">🔢 Code</button>
        </div>
        <div class="row"><button data-a="trklib">📂 Strecke laden (.TRK)</button><button data-a="themes" class="themebtn" title="Landschaft: ${this.themeLabel(env)}" aria-label="Landschaft: ${this.themeLabel(env)}">${this.themeIcon(env)} Landschaft</button><button data-a="wetterwahl" class="themebtn" title="Wetter: ${this.wetterLabel(env)}" aria-label="Wetter: ${this.wetterLabel(env)}">${this.wetterIcon(env)} Wetter</button><button data-a="zeitwahl" class="themebtn" title="Tageszeit: ${this.zeitLabel(env)}" aria-label="Tageszeit: ${this.zeitLabel(env)}">${this.zeitIcon(env)} Tageszeit</button></div>
        <div class="row">
          <button data-a="settings">⚙️ Optionen</button>
          <button data-a="help">🎮 Steuerung</button>
          <button data-a="credits">ℹ️ Credits</button>
        </div>
      </div>`;
    this.show('menu');
    const tmap = document.querySelector('#menu canvas.tmap');
    if (tmap) drawLayoutMap(tmap, env.layout, env.track);
    this.wipe(false);
    this.setTouchMode(false);
    $('#hud').classList.remove('show');
    $('#replayui').classList.remove('show');
  }
  // 2.0 Neue Grafik: Knopf im Menü. Ohne ?ff=1 führt er in den F&F-Zeichner (src/ff/ffmodus.js; seit S3 jede Strecke), mit ?ff=1 zurück
  // zum Spiel mit allen Strecken. Der Wechsel lädt die Seite neu (die Schalter des ff-Modus stehen in der Adresse, index.html).
  ffKnopf() {
    if (typeof window !== 'undefined' && window.__grafik && window.__grafik.grund === 'geraet') return '';   // 2.2: Gerät kann die neue Grafik nicht – kein Knopf
    return FF_MODUS
      ? '<button data-a="ffgrafik" data-v="0" class="themebtn ffbtn" title="Zurück zur klassischen Grafik">↩ Alte Grafik</button>'
      : '<button data-a="ffgrafik" data-v="1" class="themebtn ffbtn" title="Grafik von Fast &amp; Fable (Standard)">✨ Neue Grafik</button>';
  }
  // n35 Online: Knopf im Menü (Vorbau: nur mit ?online=1 bzw. ?raum=) – im Raum „👥 Lobby AB-CD“
  onlineKnopf() {
    if (!this.a.onlineMenue && !(this.a.onlineLabel && this.a.onlineLabel())) return '';
    const L = this.a.onlineLabel ? this.a.onlineLabel() : null;
    return `<button data-a="online" class="themebtn onbtn" title="Mit Freunden fahren">👥 ${L ? 'Lobby ' + L : 'Online'}</button>`;
  }
  // Kulissen (n20): Einstellung „Landschaft“ – passend (aus Seed/Horizont) oder fest ein Thema für alle Strecken
  themeLabel(env) {
    const v = this.store.settings.theme || 'auto';
    if (env && env.themeRandom && THEMES[env.theme]) return `🎲 Zufall (${THEMES[env.theme].icon} ${THEMES[env.theme].name})`;
    if (v !== 'auto' && THEMES[v]) return `${THEMES[v].icon} ${THEMES[v].name}`;
    const a = env && env.layout ? themeAuto(env.layout) : null;
    return `passend${a ? ` (${THEMES[a].icon} ${THEMES[a].name})` : ''}`;
  }
  themeIcon(env) {
    const v = this.store.settings.theme || 'auto';
    const id = env && env.themeRandom ? env.theme : v !== 'auto' && THEMES[v] ? v : env && env.theme;
    return THEMES[id] ? THEMES[id].icon : '🏞️';
  }
  showThemes() {
    const v = this.store.settings.theme || 'auto';
    const a = this.env && this.env.layout ? themeAuto(this.env.layout) : 'land';
    const btn = (id, ic, name, desc) => `<button data-a="theme" data-v="${id}" class="themeopt ${v === id ? 'on' : ''}"><b>${ic} ${name}</b><span>${desc}</span></button>`;
    this.sheet('Landschaft', `
      <p class="hint">Jede Strecke liegt in einer Landschaft mit eigenem Himmel, Licht, Boden, Pflanzen und Bauten am Horizont. <b>Passend</b>: das Thema folgt aus dem Strecken-Code (bzw. dem Horizont einer .TRK-Strecke). Die Fahrbahn und die Bestzeiten ändern sich nie – nur die Kulisse.</p>
      <div class="themegrid">${btn('auto', '🎯', 'Passend zur Strecke', `hier: ${THEMES[a].icon} ${THEMES[a].name}`)}${THEME_IDS.map((id) => btn(id, THEMES[id].icon, THEMES[id].name, THEMES[id].desc)).join('')}</div>`);
  }
  // n32: Einstellung „Wetter“ – passend (meist klar, gelegentlich Regen/Schnee je Strecke und Landschaft) oder fest
  wetterLabel(env) {
    const v = this.store.settings.wetter || 'auto';
    if (v !== 'auto' && WETTER[v]) return `${WETTER[v].icon} ${WETTER[v].name}`;
    const a = env && env.wetter && WETTER[env.wetter] ? env.wetter : null;
    return `passend${a ? ` (${WETTER[a].icon} ${WETTER[a].name})` : ''}`;
  }
  wetterIcon(env) {
    const v = this.store.settings.wetter || 'auto';
    const id = v !== 'auto' && WETTER[v] ? v : env && env.wetter;
    return WETTER[id] && id !== 'klar' ? WETTER[id].icon : '🌦️';
  }
  // n32 Nachtrag: Einstellung „Tageszeit“ – passend (meist Tag, gelegentlich Abend/Nacht je Strecke) oder fest
  zeitLabel(env) {
    const v = this.store.settings.zeit || 'auto';
    if (v !== 'auto' && ZEIT[v]) return `${ZEIT[v].icon} ${ZEIT[v].name}`;
    const a = env && env.zeit && ZEIT[env.zeit] ? env.zeit : null;
    return `passend${a ? ` (${ZEIT[a].icon} ${ZEIT[a].name})` : ''}`;
  }
  zeitIcon(env) {
    const v = this.store.settings.zeit || 'auto';
    const id = v !== 'auto' && ZEIT[v] ? v : env && env.zeit;
    return ZEIT[id] && id !== 'tag' ? ZEIT[id].icon : '🕒';
  }
  showZeit() {
    const v = this.store.settings.zeit || 'auto';
    const a = this.env && this.env.layout && this.env.theme ? zeitAuto(this.env.layout, this.env.theme) : 'tag';
    const btn = (id, ic, name, desc) => `<button data-a="zeit" data-v="${id}" class="themeopt ${v === id ? 'on' : ''}"><b>${ic} ${name}</b><span>${desc}</span></button>`;
    this.sheet('Tageszeit', `
      <p class="hint">Nur fürs Auge: Abend und Nacht ändern Himmel und Licht – Fahrphysik, Strecke und Bestzeiten bleiben gleich. Nachts leuchten Flutlicht, Scheinwerfer, Lichterketten und Fenster; mit Regen spiegelt die nasse Fahrbahn die Lichter. <b>Passend</b>: meist Tag, manchmal Abend oder Nacht, je nach Strecke.</p>
      <div class="themegrid">${btn('auto', '🎯', 'Passend', `hier: ${ZEIT[a].icon} ${ZEIT[a].name}`)}${ZEIT_IDS.map((id) => btn(id, ZEIT[id].icon, ZEIT[id].name, ZEIT[id].desc)).join('')}</div>`);
  }
  showWetter() {
    const v = this.store.settings.wetter || 'auto';
    const a = this.env && this.env.layout && this.env.theme ? wetterAuto(this.env.layout, this.env.theme) : 'klar';
    const btn = (id, ic, name, desc) => `<button data-a="wetter" data-v="${id}" class="themeopt ${v === id ? 'on' : ''}"><b>${ic} ${name}</b><span>${desc}</span></button>`;
    this.sheet('Wetter', `
      <p class="hint">Nur fürs Auge: Regen und Schnee ändern Himmel, Licht und Fahrbahn-Optik – Grip, Fahrphysik, Strecke und Bestzeiten bleiben gleich. <b>Passend</b>: meist klar, manchmal Regen oder Schnee, je nach Strecke und Landschaft (Schnee nie in Wüste und Tropen).</p>
      <div class="themegrid">${btn('auto', '🎯', 'Passend', `hier: ${WETTER[a].icon} ${WETTER[a].name}`)}${WETTER_IDS.map((id) => btn(id, WETTER[id].icon, WETTER[id].name, WETTER[id].desc)).join('')}</div>`);
  }
  // ---------- KI-Gegner (n34) ----------
  gegnerLabel() {
    const G = gegnerOptionen(location.search, this.store.settings);
    return G.anzahl ? `${G.anzahl} Gegner · ${STAERKEN[G.staerke].name}` : 'Gegner: Aus';
  }
  showGegner() {
    const S = this.store.settings, G = gegnerOptionen(location.search, S);
    const seg = (act, list, cur) => `<div class="seg">${list.map(([k, n]) => `<button data-a="${act}" data-v="${k}" class="${String(cur) === String(k) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    const sw = (act, on, label) => `<button data-a="${act}" class="${on ? 'on' : ''}">${on ? '✅' : '⬜'} ${label}</button>`;
    this.sheet('🏁 Gegner', `
      ${G.url ? '<p class="hint">Der Link-Zusatz <code>?gegner=</code> gilt vorrangig.</p>' : ''}
      <div class="lbl">Anzahl</div>
      ${seg('gegner', GEGNER_ANZAHLEN.map((n) => [n, n ? String(n) : 'Aus']), G.anzahl)}
      <div class="lbl">Stärke</div>
      ${seg('gstaerke', Object.entries(STAERKEN).map(([k, s]) => [k, s.name]), G.staerke)}
      <p class="hint">${{ locker: '<b>Locker:</b> fahren unter dem Limit, verbremsen sich ab und zu, verpatzen manchmal einen Stunt – gut zum Üben.', ebenbuertig: '<b>Ebenbürtig:</b> etwa wie ein guter Fahrer auf Mittel – sauber, mit wenigen Fehlern, mal vorn, mal hinten.', profi: '<b>Profi:</b> so schnell wie der Autopilot, auf der Ideallinie, fast fehlerfrei.' }[G.staerke]} Jeder Gegner fährt mit derselben Physik wie du, hat seinen eigenen Stil (aggressiv oder sauber), Namen und Lack. In Looping, Röhre und Korkenzieher wird nicht überholt.</p>
      <div class="lbl">Dein Startplatz</div>
      ${seg('gstart', Object.entries(STARTPLAETZE), G.startplatz)}
      <div class="row">${sw('gschilder', G.schilder, 'Namen-Schilder')}${sw('gaufhol', G.aufholhilfe, '🪢 Gegner bleiben in der Nähe')}</div>
      <p class="hint">Rennen mit Gegnern zählen in eine <b>eigene Bestzeiten-Liste</b> – deine Solo-Zeiten bleiben unberührt. Das Rennen endet, wenn du im Ziel bist; wer dann noch fährt, darf höchstens 10 s weiterfahren, danach wird seine Zeit hochgerechnet. Auf Leicht weicht die Hilfe den Gegnern aus, Berührungen sind sanft; auf Original kann ein harter Stoß zum Crash führen.${G.aufholhilfe ? ' <b>🪢 Gegner bleiben in der Nähe:</b> wer weit vorn ist, fährt vorsichtiger und wartet, wer weit hinten ist, holt auf – egal wie du fährst, das Feld bleibt um dich herum. Deine Physik und Zeit ändern sich nicht. Aus = echtes Rennen.' : ' Ohne „Gegner bleiben in der Nähe“ fährt jeder sein eigenes Tempo (echtes Rennen).'}</p>`);
  }
  // HUD: Platz „3/6“, Abstand zum Vorder- und Hintermann (4 × je Sekunde aktualisiert); feld = null blendet aus
  // n35 Kurzrufe über den Autos: liste = [{ id, e, x, y, a }] (Bildschirm-px, a = Deckkraft); Elemente werden wiederverwendet
  rufe(liste) {
    const C = $('#rufe'), els = C.children;
    while (els.length < liste.length) C.appendChild(document.createElement('i'));
    for (let k = 0; k < els.length; k++) {
      const el = els[k], r = liste[k];
      if (!r) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      if (el.textContent !== r.e) el.textContent = r.e;
      el.style.display = '';
      el.style.transform = `translate(${r.x.toFixed(0)}px, ${r.y.toFixed(0)}px) translate(-50%, -100%) scale(${r.s.toFixed(2)})`;
      el.style.opacity = r.a.toFixed(2);
    }
  }
  hudGegner(feld, race) {
    const E = $('#hud .gpos');
    if (!feld) { if (this._gp) { this._gp = ''; E.innerHTML = ''; E.classList.remove('show'); } return; }
    const now = performance.now();
    if (now - (this._gpT || 0) < 250) return;
    this._gpT = now;
    const L = feld.stand(race), i = L.findIndex((e) => e.spieler);
    if (i < 0) return;
    const me = L[i], vor = L[i - 1], hin = L[i + 1];
    const s = (x) => (x == null ? '' : x.toFixed(1).replace('.', ','));
    const html = `<b>Platz ${me.platz}/${L.length}</b>${vor && me.vor != null ? `<i class="v">▲ ${vor.name.split(' ')[0]} +${s(me.vor)} s</i>` : ''}${hin && me.hinter != null ? `<i class="h">▼ ${hin.name.split(' ')[0]} −${s(me.hinter)} s</i>` : ''}`;
    if (html !== this._gp) { this._gp = html; E.innerHTML = html; E.classList.add('show'); }
  }
  // Zieltabelle (Ergebnis): alle Autos mit Zeit, Abstand zum Sieger, * = hochgerechnet
  gegnerTabelle(L) {
    if (!L || !L.length) return '';
    const sieg = L[0].zeit;
    const rows = L.map((e) => `<tr class="${e.spieler ? 'me' : ''}"><td>${e.platz}.</td><td><span class="gnr" style="background:${e.spieler ? '#fff' : '#' + (e.farbe || 0).toString(16).padStart(6, '0')}">${e.nummer}</span> ${e.name}</td><td>${e.zeit != null ? fmtTime(e.zeit) + (e.hochgerechnet ? '*' : '') : '–'}</td><td>${e.platz > 1 && e.zeit != null && sieg != null ? '+' + (e.zeit - sieg).toFixed(2).replace('.', ',') : ''}</td></tr>`).join('');
    return `<table class="gtab">${rows}</table>${L.some((e) => e.hochgerechnet) ? '<div class="gnote">* noch unterwegs – Zeit hochgerechnet</div>' : ''}`;
  }
  assistHint(k) {
    const wreck = this.store.settings.wreck;
    const crash = wreck
      ? { easy: 'Crash? Wrack, dann automatisch 3 s zurück.', medium: 'Crash heißt Wrack, dann 3 s zurück.', original: 'Crash heißt Wrack.' }[k]
      : `Crash? Sofort zurück auf die Fahrbahn, +${PENALTY} s.`;
    return {
      easy: 'Ohne Bestzeit-Wertung – deine Zeit wird nur notiert. Gas und Stunts macht das Auto selbst, deine Bremse geht immer vor. Die Hilfe hält dich auf der Fahrbahn und lenkt einen Teil der Kurven – die Ideallinie triffst du, wenn du etwas mitlenkst (ohne Lenken driftet das Auto in Kurven nach außen und wird langsamer). Drückst du deutlich über den Rand hinaus, hast du Vorrang – auch quer durchs Gelände. Loslassen führt sanft zurück. Abkürzen zählt nicht (zurück an die Stelle). ',
      medium: 'Du lenkst und bremst selbst – die farbige Ideallinie (grün Gas, gelb vom Gas, rot bremsen) und ein kurzer Hinweis „Bremsen!“ mit Ton zeigen, wo. Kein Zug zur Linie, dafür mehr Bodenhaftung als Original. Im Looping und in der Röhre hält eine Spurhilfe die Fahrbahnmitte (deutlich lenken schaltet sie ab). Stabilitätshilfe beim Rutschen, Rückspul-Knopf. ',
      original: 'Keine Hilfen – wie 1990. ',
    }[k] + crash;
  }
  refresh() { if (this.screen === 'menu' && this.env) this.showMenu(this.env); }
  action(a, v) {
    const A = this.a, S = this.store.settings;
    switch (a) {
      case 'start': A.startRace(); break;
      case 'ffgrafik':   // 2.2: Wahl merken und die Seite im anderen Zeichner neu laden (index.html entscheidet; ?ff=0 hält die alte Grafik auch ohne Speicher)
        try { localStorage.setItem('stuntbahn.grafik', v === '1' ? 'neu' : 'alt'); localStorage.removeItem('stuntbahn.ffstart'); } catch (e) { /* ohne Speicher gilt die Adresse */ }
        location.href = location.pathname + (v === '1' ? '' : '?ff=0'); break;
      case 'hintmore': if (arguments[2]) arguments[2].classList.toggle('open'); break;   // n28: Hinweis quer auf 3 Zeilen gekürzt, Tippen klappt auf
      case 'assist': A.setAssist(v); if (this.screen === 'pause') this.showPause(true); break;
      case 'diff': S.diff = +v; this.store.save(); this.refresh(); break;
      case 'random': A.newTrack((Math.random() * 90000 + 1000) | 0, S.diff || 2, undefined, true); break;   // würfelt auch die Landschaft
      case 'today': A.newTrack(daySeed(), 2); break;
      case 'flat': S.trackMode = v === '1' ? 'flat' : 'gel'; this.store.save(); this.refresh(); break;
      case 'mode': { S.trackMode = v; this.store.save(); this.refresh(); const md = MODES.find((q) => q[0] === v); if (md) this.toast(`${md[1]} ${md[2]}: ${md[3]}`, 2800); break; }
      case 'code': {
        // „4711-2“ = die bisherige (flache) Strecke wie immer, „4711-2-3d“ = Hochstraße (n19), „4711-2-g“ = Gelände (n22);
        // ohne Stufe die gewählte. n33: „h“ am Ende = mit den neuen Hindernissen (4711-2-gh, 4711-2-3dh, 4711-2-h), ohne „h“
        // baut der Generator wie bis n32 (alte Codes behalten ihr Layout)
        // n42: „p“ am Ende = Generator-Version 3 (alle Pflicht-Hindernisse, seltene Original-Teile), „h“ = Version 2
        const c = prompt('Strecken-Code (z. B. 4711-2-gp, 4711-2-3dp oder 4711-2-p; „h“ = Hindernisse wie bis Oktober, ohne Zusatz wie vor den neuen Hindernissen):', this.env && !this.env.meta.imported ? this.env.meta.key : '');
        if (c) { const m = /^\s*(\d+)(?:\s*-\s*([123]))?(?:\s*-?\s*(3d|g))?(?:\s*-?\s*(h|p))?\s*$/i.exec(c); if (m) A.newTrack(+m[1], +(m[2] || S.diff || 2), m[3] ? (m[3].toLowerCase() === 'g' ? 'gel' : '3d') : 'flat', undefined, m[4] ? (m[4].toLowerCase() === 'p' ? 3 : 2) : 1); else this.toast('Ungültiger Code'); }
        break;
      }
      case 'settings': this.showSettings(); break;
      case 'themes': this.showThemes(); break;
      case 'theme': A.setTheme(v); break;
      case 'wetterwahl': this.showWetter(); break;   // n32
      case 'wetter': A.setWetter(v); break;
      case 'zeitwahl': this.showZeit(); break;   // n32 Nachtrag
      case 'zeit': A.setZeit(v); break;
      // n34 KI-Gegner: Anzahl, Stärke, Startplatz, Namen-Schilder, Aufholhilfe (gespeichert; URL ?gegner= hat Vorrang)
      case 'gegnerwahl': this.showGegner(); break;
      case 'gegner': S.gegner = +v; this.store.save(); this.showGegner(); break;
      case 'gstaerke': S.gegnerStaerke = v; this.store.save(); this.showGegner(); break;
      case 'gstart': S.gegnerStart = v; this.store.save(); this.showGegner(); break;
      case 'gschilder': S.gegnerSchilder = S.gegnerSchilder === false; this.store.save(); this.showGegner(); break;
      case 'gaufhol': S.aufholhilfe = S.aufholhilfe === false; this.store.save(); this.showGegner(); break;
      case 'schaden': S.schaden = v; this.store.save(); this.showSettings(); break;   // n34-Nachtrag, gilt ab dem nächsten Rennen
      case 'trklib': this.showLibrary(); break;
      case 'trkpick': this.fileInput.click(); break;
      case 'trkplay': A.playImported(v); break;
      case 'samtoggle': this.samToggle(); break;
      case 'samchip': this.samChip(v); break;
      case 'samfilter': this.samSave({ fo: !this.samView().fo }); this.samRender(true); break;
      case 'samreset': { const o = this.samView(); this.store.settings.sam = { ...DEFAULT_VIEW, open: o.open, fo: o.fo, sort: o.sort }; this.store.save(); this.samRender(); break; }
      case 'trkdel': {
        const t = A.trkLib.get(v);
        if (t && confirm(`„${t.name}“ löschen? Bestzeiten und Geisterautos dieser Strecke gehen verloren.`)) A.deleteImported(v);
        break;
      }
      case 'help': this.showHelp(); break;
      case 'credits': this.showCredits(); break;
      case 'close': this.showMenu(this.env); break;
      case 'toggle': S[v] = !S[v]; this.store.save(); if (v === 'sound' && S.sound) A.sound.unlock(); if (v === 'sound' && !S.sound) A.sound.stop(); if (v === 'tilt') A.input.enableTilt(S.tilt); this.showSettings(); break;
      case 'paint': A.setPaint(PAINTS[+v].color); this.showSettings(); break;
      case 'rewind': A.rewind(); break;
      case 'reset': A.reset(); break;   // n41: ↺ Reset auf die Strecke (HUD)
      case 'prewind': A.pause(); A.rewind(); break;   // n41: Pause-Menü → weiter + 3 s zurück
      case 'preset': A.pause(); A.reset(); break;
      case 'linetoggle': A.toggleLine(); break;
      case 'line': if (S.assist !== 'original') A.setLine(v); if (this.screen === 'pause') this.showPause(true); else this.showSettings(); break;
      case 'cam': A.cycleCam(); break;
      case 'pause': A.pause(); break;
      case 'resume': A.pause(); break;
      case 'restart': this.show(null); A.retry(); break;
      case 'menu': A.toMenu(); break;
      case 'retry': A.retry(); break;
      case 'replay': A.startReplay(); break;
      case 'next': A.newTrack((Math.random() * 90000 + 1000) | 0, S.diff || 2); break;
      case 'rcam': this.replayCam(v); break;
      case 'rplay': this.replay.paused = !this.replay.paused; break;
      case 'rslow': this.replay.speedMul = this.replay.speedMul === 1 ? 0.3 : 1; this.toast(this.replay.speedMul === 1 ? 'Normal' : 'Zeitlupe'); break;
      case 'rend': this.showResult(this.lastRace, this.lastRes, this.env); break;
      case 'cineskip': if (A.skipCine) A.skipCine(); break;
      case 'cine': if (A.replayCine) A.replayCine(); break;
      case 'cliprec': this.lastClip = null; if (A.recordCine) A.recordCine(); break;
      case 'clipshare': if (this.lastClip) shareClip(this.lastClip.blob, this.lastClip.name).then((r) => this.toast(r === 'geteilt' ? '📤 Geteilt' : r === 'gespeichert' ? '💾 Video gespeichert' : 'Abgebrochen')); break;
      case 'tbsize': S.tbsize = v; document.body.dataset.tbsize = v; this.store.save(); this.showSettings(); break;
      case 'karte': S.karte = v; this.store.save(); this.showSettings(); break;   // n39
      case 'zuschauer': this.showSettings(); if (A.setZuschauer) Promise.resolve(A.setZuschauer(v)).then(() => { if (this.screen === 'menu') this.showSettings(); }); break;   // n40 (Welt neu, danach zurück in die Optionen)
      case 'zieljubel': S.zieljubel = v; this.store.save(); if (window.__game && window.__game.race) window.__game.race.zieljubel = zieljubelArt(location.search, S); this.showSettings(); break;   // n40
      case 'action': S.action = v; this.store.save(); if (window.__app && window.__app.action && !ACTION_URL && !window.__app.action.online) window.__app.action.stufe = v; if (this.screen === 'pause') this.showPause(true); else this.showSettings(); break;   // n36
      case 'blur': S.blur = v; this.store.save(); if (A.quality.post) A.quality.post.autoOff = false; this.showSettings(); break;
      case 'fahrstil': S.fahrstil = v; this.store.save(); if (window.__game && window.__game.race && !FAHRSTIL_URL) window.__game.race.fahrstil = v; if (this.screen === 'pause') this.showPause(true); else this.showSettings(); break;
      case 'brakehelp': S.brakeHelp = v; this.store.save(); if (window.__game && window.__game.race) window.__game.race.brakeHelp = v; this.showSettings(); break;
      case 'quality': S.quality = v; this.store.save(); A.quality.forced = v === 'auto' ? null : v; if (v !== 'auto') A.quality.tier = +v; dispatchEvent(new Event('resize')); this.showSettings(); break;
      default: if ((a === 'online' || a.startsWith('on')) && A.online) A.online(a, v, arguments[2]); break;   // n35 Online-Menü (ui/online.js)
    }
  }
  sheet(title, html, zurueck = 'close') {
    $('#sheet').innerHTML = `<div class="card sheetc"><h2>${title}</h2><div class="scroll">${html}</div><button class="big" data-a="${zurueck}">Zurück</button></div>`;
    this.show('sheet');
  }
  // ---------- Importierte Strecken ----------
  showLibrary(results) {
    const A = this.a, lib = A.trkLib;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const bests = (id) => { const b = this.bestsHtml(id); return b.now + b.old; };
    let res = '';
    if (results && results.length) {
      const ok = results.filter((r) => r.ok && !r.dup).length, dup = results.filter((r) => r.dup).length, bad = results.filter((r) => r.err);
      res = `<div class="impres${ok || dup ? '' : ' bad'}">${ok ? `✅ ${ok} Strecke${ok > 1 ? 'n' : ''} importiert` : ''}${dup ? ` · ${dup} schon vorhanden` : ''}${bad.map((r) => `<div class="err">⚠️ ${esc(r.name)}: ${esc(r.err)}</div>`).join('')}</div>`;
    }
    const entry = (id, name, sub, del) => `<div class="trk${results && results.some((r) => r.id === id && r.ok) ? ' new' : ''}">
        <canvas width="120" height="120" data-mm="${esc(id)}"></canvas>
        <div class="ti"><b>${esc(name)}</b><small>${sub}</small><div class="tbests">${bests(id)}</div></div>
        <div class="tbtn"><button class="go" data-a="trkplay" data-v="${esc(id)}" aria-label="Fahren">▶ Fahren</button>${del ? `<button data-a="trkdel" data-v="${esc(id)}" aria-label="Löschen">🗑</button>` : ''}</div>
      </div>`;
    const mine = lib.list.map((t) => entry(t.id, t.name, `${esc(t.file || '')} · ${t.added}${t.meta && t.meta.author ? ' · von ' + esc(t.meta.author) : ''}`, true)).join('');
    const demos = A.showcase.map((d) => entry(d.id, d.name, 'eigene Beispielstrecke', false)).join('');
    this._samEntry = (t) => entry(t.id, t.name, this.samSub(t), false).replace('<div class="tbests">', `<div class="tst">${this.samStunts(t)}</div><div class="tbests">`);
    // Sammlung (eigene Strecken, eingeklappt; lädt erst beim Aufklappen). Paket fehlt → Abschnitt weg, ohne Meldung
    const sam = A.sammlung, V = this.samView();
    const samHtml = !sam || sam.failed ? '' : `<div class="sam" id="sam">
        <button class="samhead" data-a="samtoggle" aria-expanded="${V.open ? 'true' : 'false'}"><span><b>⭐ Sammlung (${sam.meta ? sam.meta.count : 250})</b><small>Neue Strecken im Stil der beliebtesten Stunts-Wettbewerbe</small></span><i>${V.open ? '▾' : '▸'}</i></button>
        <div class="sambody"${V.open ? '' : ' hidden'}></div></div>`;
    this.sheet('Strecken laden (.TRK)', `
      ${res}
      <div class="row"><button class="big go" data-a="trkpick">📂 Datei wählen …</button></div>
      <p class="hint">Strecken des Stunt-Klassikers (.TRK), Replays (.RPL, enthalten die Strecke) oder ganze ZIP-Archive.
      <span class="desk">Am Computer auch einfach ins Fenster ziehen.</span> Die Strecken bleiben nur in diesem Browser.
      Quellen: <b>zak.stunts.hu</b> → Downloads (Track-Pack), <b>archive.org</b> → „stunts tracks“.</p>
      <div class="lbl">Meine Strecken (${lib.list.length})</div>
      ${mine || '<p class="hint">Noch keine importiert.</p>'}
      ${samHtml}
      <div class="lbl">Beispiele</div>
      ${demos}`);
    if (V.open && samHtml) this.samRender();
    // nach einem Import den (ersten) neuen Eintrag zeigen
    const fresh = document.querySelector('#sheet .trk.new');
    if (fresh) fresh.scrollIntoView({ block: 'center' });
    // Minikarten erst zeichnen, wenn sie ins Bild scrollen (Bibliothek bis 400 Strecken)
    const draw = (cv) => {
      if (cv.dataset.done) return;
      cv.dataset.done = '1';
      const id = cv.dataset.mm;
      try {
        const bytes = id.startsWith('demo-') ? A.showcaseBytes(id) : id.startsWith('sam-') ? A.sammlung.bytes(id) : lib.bytes(id);
        const trk = parseTrk(bytes, id);
        drawMinimap(cv, trk, trkToLayout(trk).layout);
      } catch (e) {
        const g = cv.getContext('2d'); g.fillStyle = '#402020'; g.fillRect(0, 0, cv.width, cv.height);
        g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText('⚠️ Fehler', 20, 64);
        cv.title = e.message;
      }
    };
    this._mmDraw = draw;
    this.observeMinimaps();
  }
  // Minikarten erst zeichnen, wenn sie ins Bild scrollen (auch nach dem Neuaufbau der Sammlungs-Liste)
  observeMinimaps() {
    const cvs = [...document.querySelectorAll('#sheet canvas[data-mm]:not([data-done])')];
    if (typeof IntersectionObserver === 'undefined') { cvs.forEach(this._mmDraw); return; }
    if (!this._mmObs || this._mmRoot !== document.querySelector('#sheet .scroll')) {
      if (this._mmObs) this._mmObs.disconnect();
      this._mmRoot = document.querySelector('#sheet .scroll');
      this._mmObs = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { this._mmDraw(e.target); this._mmObs.unobserve(e.target); } }, { root: this._mmRoot, rootMargin: '200px' });
    }
    cvs.forEach((cv) => this._mmObs.observe(cv));
  }
  // ---------- Sammlung ----------
  samView() { return { ...DEFAULT_VIEW, ...(this.store.settings.sam || {}) }; }
  samSave(patch) { this.store.settings.sam = { ...this.samView(), ...patch }; this.store.save(); }
  samSub(t) {
    const m = this.a.sammlung.meta;
    return `${SAM_DIFF[t.d][0]} ${SAM_DIFF[t.d][1]} · ${(t.m / 1000).toFixed(2).replace('.', ',')} km (${lengthClass(t.m, m.lengthBounds)}) · ${HORIZONS[t.h]}`;
  }
  samStunts(t) { return Object.entries(t.st || {}).filter(([k]) => SAM_STUNTS[k]).map(([k, n]) => `<span title="${SAM_STUNTS[k][1]}">${SAM_STUNTS[k][0]}${n > 1 ? '×' + n : ''}</span>`).join(' '); }
  samCtx() {
    const S = this.store.settings;
    return {
      // Leicht hat keine Bestzeit (n15) → Sortierung „eigene Bestzeit“ nimmt dort die bessere aus Mittel/Original
      best: (id) => S.assist !== 'easy' ? this.store.bestFor(id, S.assist) : [this.store.bestFor(id, 'medium'), this.store.bestFor(id, 'original')].filter(Boolean).sort((a, b) => a.time - b.time)[0] || null,
      hasBest: (id) => ['medium', 'original'].some((k) => this.store.bestFor(id, k)),
      played: S.samPlayed || {}, lengthBounds: this.a.sammlung.meta.lengthBounds,
    };
  }
  async samToggle() {
    const open = !this.samView().open;
    this.samSave({ open });
    const box = document.getElementById('sam');
    if (!box) return;
    box.querySelector('.samhead').setAttribute('aria-expanded', open ? 'true' : 'false');
    box.querySelector('.samhead i').textContent = open ? '▾' : '▸';
    box.querySelector('.sambody').hidden = !open;
    if (open) this.samRender();
  }
  samChip(v) {
    const [g, x] = v.split(':');
    const V = this.samView();
    if (g === 'never' || g === 'mine') this.samSave({ [g]: !V[g] });
    else {
      const val = g === 'd' || g === 'h' ? +x : x;
      const arr = V[g].includes(val) ? V[g].filter((y) => y !== val) : [...V[g], val];
      this.samSave({ [g]: arr });
    }
    this.samRender(true);
  }
  // Inhalt des aufgeklappten Abschnitts (lädt das Paket beim ersten Mal); listOnly: nur Chips + Liste neu
  async samRender(listOnly = false) {
    const sam = this.a.sammlung, box = document.getElementById('sam');
    if (!box) return;
    const body = box.querySelector('.sambody');
    if (!sam.ready) {
      body.innerHTML = '<p class="hint">Sammlung wird geladen …</p>';
      await sam.load();
      if (!sam.ready) { box.remove(); return; }          // Paket fehlt: Abschnitt ausblenden, keine Meldung
      if (!document.getElementById('sam')) return;
      box.querySelector('.samhead b').textContent = `⭐ Sammlung (${sam.meta.count})`;
    }
    const V = this.samView(), ctx = this.samCtx(), meta = sam.meta;
    const list = filterSort(sam.list, V, ctx);
    const chip = (g, val, label, on, title = '') => `<button class="chip${on ? ' on' : ''}" data-a="samchip" data-v="${g}:${val}" aria-pressed="${on ? 'true' : 'false'}"${title ? ` title="${title}"` : ''}>${label}</button>`;
    const km = (x) => (x / 1000).toFixed(1).replace('.', ',');
    const hs = [...new Set(sam.list.map((t) => t.h))].sort((a, b) => a - b);
    const nOn = V.d.length + V.len.length + V.st.length + V.h.length + (V.never ? 1 : 0) + (V.mine ? 1 : 0);
    const head = `<div class="samcount"><button class="samfbtn${nOn ? ' on' : ''}" data-a="samfilter" aria-expanded="${V.fo ? 'true' : 'false'}">⚙️ Filter${nOn ? ` (${nOn})` : ''} ${V.fo ? '▾' : '▸'}</button><span>${list.length} von ${sam.list.length}</span>${V.q || nOn ? '<button data-a="samreset">Zurücksetzen</button>' : ''}</div>`;
    const chips = head + `<div class="chips"${V.fo ? '' : ' hidden'}>
        <div class="cg"><span>Schwierigkeit</span>${[1, 2, 3].map((d) => chip('d', d, SAM_DIFF[d][0] + ' ' + SAM_DIFF[d][1], V.d.includes(d))).join('')}</div>
        <div class="cg"><span>Länge</span>${chip('len', 'kurz', 'kurz', V.len.includes('kurz'), `unter ${km(meta.lengthBounds[0])} km`)}${chip('len', 'mittel', 'mittel', V.len.includes('mittel'), `${km(meta.lengthBounds[0])}–${km(meta.lengthBounds[1])} km`)}${chip('len', 'lang', 'lang', V.len.includes('lang'), `ab ${km(meta.lengthBounds[1])} km`)}</div>
        <div class="cg"><span>Enthält</span>${Object.entries(SAM_STUNTS).map(([k, [ic, n]]) => chip('st', k, ic + ' ' + n, V.st.includes(k))).join('')}</div>
        <div class="cg"><span>Landschaft</span>${hs.map((h) => chip('h', h, HORIZONS[h], V.h.includes(h))).join('')}</div>
        <div class="cg"><span>Meine</span>${chip('never', 1, 'noch nie gefahren', V.never)}${chip('mine', 1, 'mit meiner Bestzeit', V.mine)}</div>
      </div>`;
    const rows = list.length ? list.map(this._samEntry).join('') : '<p class="hint">Keine Strecke passt – Filter lockern.</p>';
    if (listOnly && body.querySelector('.samres')) {
      body.querySelector('.samres').innerHTML = chips + `<div class="samlist">${rows}</div>`;
    } else {
      const day = sam.today();
      body.innerHTML = `
        <div class="samday"><div class="lbl">📅 Strecke des Tages</div>${this._samEntry(day)}</div>
        <p class="hint samlink">Original-Strecken der Community: auf <a href="https://zak.stunts.hu/tracks" target="_blank" rel="noopener">zak.stunts.hu</a> laden und hier importieren (.TRK oder .ZIP)</p>
        <div class="samctl">
          <input type="search" class="samq" placeholder="🔍 Name suchen" value="${String(V.q).replace(/"/g, '&quot;')}" enterkeyhint="search" autocomplete="off" aria-label="Sammlung nach Namen durchsuchen">
          <label class="samsort"><span>Sortieren</span><select class="samsel" aria-label="Sortierung">${Object.entries(SAM_SORTS).map(([k, n]) => `<option value="${k}"${V.sort === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        </div>
        <div class="samres">${chips}<div class="samlist">${rows}</div></div>`;
      const qi = body.querySelector('.samq');
      qi.addEventListener('input', () => { this.samSave({ q: qi.value }); clearTimeout(this._samT); this._samT = setTimeout(() => this.samRender(true), 120); });
      qi.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') qi.blur(); });
      body.querySelector('.samsel').addEventListener('change', (e) => { this.samSave({ sort: e.target.value }); this.samRender(true); });
    }
    this.observeMinimaps();
  }
  // n36: Action-Momente Aus/Selten/Oft (Optionen und Pause)
  actionSeg() {
    const st = actionStufe(location.search, this.store.settings);
    return `<div class="seg" data-g="action">${[['aus', 'Aus'], ['selten', 'Selten'], ['oft', 'Oft']].map(([k, n]) => `<button data-a="action" data-v="${k}" class="${st === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  }
  showSettings() {
    const S = this.store.settings;
    const onoff = (k, label) => `<button data-a="toggle" data-v="${k}" class="${S[k] ? 'on' : ''}">${S[k] ? '✅' : '⬜'} ${label}</button>`;
    this.sheet('Optionen', `
      <div class="row">${onoff('sound', 'Ton')}${onoff('ghost', 'Geisterauto')}${onoff('tilt', 'Lenken durch Neigen')}</div>
      <div class="lbl">Tastengröße (Handy, Mittel/Original)</div>
      <div class="seg" data-g="tbsize">${[['normal', 'Normal'], ['gross', 'Groß'], ['riesig', 'Riesig']].map(([k, n]) => `<button data-a="tbsize" data-v="${k}" class="${(S.tbsize || 'gross') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="lbl">Extras</div>
      <div class="row">${onoff('extras', '🦘🔥 Hüpfer & Nitro')}${S.extras ? onoff('autoExtras', '🤖 Extras automatisch (Leicht)') : ''}</div>
      <p class="hint">${S.extras
        ? `${COOLDOWN.on ? `<b>Hüpfer</b> (🦘, ~3,5 m hoch, nur mit Bodenkontakt${HOP.frei ? '' : ', nicht in Looping/Röhre/Korkenzieher/an Schanzen'}) und <b>Nitro</b> (🔥, ${NITRO.dur} s kräftiger Schub) so oft du willst – nach jedem Einsatz lädt der Knopf kurz nach (Hüpfer ${COOLDOWN.hop} s, Nitro ${COOLDOWN.nitro} s nach dem Ausbrennen).` : `Je Runde <b>1× Hüpfer</b> (🦘, ~3,5 m hoch, nur mit Bodenkontakt${HOP.frei ? '' : ', nicht in Looping/Röhre/Korkenzieher/an Schanzen'}) und <b>1× Nitro</b> (🔥, ${NITRO.dur} s kräftiger Schub). An Start/Ziel wieder voll.`} <span class="desk">Leertaste / Shift oder N, </span>Gamepad B / RB.${S.autoExtras ? ' Auf <b>Leicht</b> zündet der Autopilot den Nitro ' + (LOHN.tank && COOLDOWN.on ? 'auf jeder lohnenden Geraden, sobald er bereit ist,' : 'auf der längsten Geraden') + ' und hüpft nur, wo es sicher ist (über Bodenwellen) – du kannst jederzeit selbst drücken.' : ''}`
        : '<b>Aus:</b> ohne Hüpfer und Nitro wie im Original. Bestzeiten mit und ohne Extras werden getrennt gezählt.'}</p>
      <div class="lbl">Autopilot-Fahrstil (Leicht)</div>
      ${this.fahrstilSeg()}
      <p class="hint">${(S.fahrstil || 'brachial') === 'brachial' ? '<b>Brachial</b> (Standard): Der Autopilot fährt am Limit – driftet quer durch die Kurven, mit Qualm und Gegenlenken, ab und zu ein Beinahe-Dreher oder ein Ausritt mit zwei Rädern ins Gras. Er lenkt dabei selbst; deutlich lenken übernimmt wie bisher. Loopings, Röhren, Schanzen, Steilkurven und Hochstraßen ohne Bande fährt er sauber.' : '<b>Sauber:</b> wie bis Oktober 2026 – mit Reserve, ohne Rutschen; du lenkst in Kurven etwas mit.'}${FAHRSTIL_URL ? ' (Link-Zusatz <code>?fahrstil=' + FAHRSTIL_URL + '</code> gilt vorrangig.)' : ''}</p>
      <div class="lbl">Bremshilfe (Mittel)</div>
      <div class="seg" data-g="brakehelp">${Object.entries(BRAKE_HELP_MODES).map(([k, n]) => `<button data-a="brakehelp" data-v="${k}" class="${(S.brakeHelp || 'hint') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <p class="hint">${{ off: '<b>Aus:</b> keine Anzeige, kein Eingriff – nur die farbige Ideallinie.', hint: '<b>Hinweis</b> (Standard): Kurz „Bremsen!“ mit Ton, wenn du vor einer Kurve oder einem Stunt zu schnell bist. Die Hilfe bremst nie selbst.', soft: '<b>Sanft:</b> wie Hinweis; zusätzlich bremst die Hilfe leicht mit, wenn du deutlich zu schnell bist (> 15 %) und nicht Vollgas gibst. Vollgas gibt sie sofort frei.' }[S.brakeHelp || 'hint']}</p>
      <div class="lbl">Replay</div>
      <div class="row">${onoff('cine', '🎬 Kino-Replay nach dem Ziel')}</div>
      <p class="hint">${S.cine ? '<b>An</b> (Standard): Nach dem Zieleinlauf läuft ein kurzer Highlight-Film (15–30 s) mit den besten Momenten deiner Fahrt – Zeitlupe, Drohne, Action-Cam, Tele. Antippen überspringt ihn, danach kommt das Ergebnis.' : '<b>Aus:</b> Nach dem Ziel gleich das Ergebnis. Den Film gibt es dort weiter über „🎬 Highlights“.'} Das Replay der ganzen Fahrt (📼) bleibt.</p>
      ${n40OptionenHtml(S, location.search)}
      <div class="lbl">🎬 Action-Momente im Rennen</div>
      ${this.actionSeg()}
      <div class="row">${onoff('blitzeArm', '⚡ Blitze reduzieren')}</div>
      <p class="hint">${{ aus: '<b>Aus:</b> keine Zeitlupe im Rennen – nur im Highlight-Film nach dem Ziel.', selten: '<b>Selten</b> (Standard): Ab und zu ein kurzer Kino-Moment mitten in der Fahrt – Zeitlupe mit Ran-Zoom im Looping, beim knappen Überholen, nach dem weitesten Sprung, beim Foto-Finish; bei großen Sprüngen <b>Bullet-Time</b>: die Zeit steht fast, die Kamera fährt im Halbkreis um dein Auto, dann geht es ruckartig weiter.', oft: '<b>Oft:</b> wie Selten, aber häufiger (frühestens alle 8 s).' }[actionStufe(location.search, S)]} Höchstens gut 1 s, nie direkt vor einer Kurve oder Bremsstelle. Die Rennuhr läuft in der Zeitlupe genauso langsam mit – kein Vor- oder Nachteil, deine Eingaben zählen weiter. <b>Online</b> nur als Bild-Effekt (die anderen fahren ja weiter), die Bullet-Time gibt es dann im Highlight-Film. ${S.blitzeArm ? '<b>Blitze reduzieren:</b> statt Weißblitz nur leichtes Aufhellen.' : ''}${ACTION_URL ? ' (Link-Zusatz <code>?action=</code> gilt vorrangig.)' : ''}</p>
      <div class="lbl">Crash</div>
      <div class="row">${onoff('wreck', '💥 Totalschaden')}</div>
      <p class="hint">${S.wreck
        ? '<b>An:</b> Crash heißt Wrack wie im Original (Leicht/Mittel: danach 3 s zurückgespult).'
        : `<b>Aus</b> (empfohlen): Crash → sofort zurück auf die Fahrbahn vor dem Stunt, mit Schwung, <b>+${PENALTY} s</b> Zeitstrafe.`}
      Gilt für alle Fahrhilfen; Bestzeiten und Geisterautos werden getrennt gezählt.</p>
      <div class="lbl">Schaden</div>
      <div class="seg" data-g="schaden">${Object.entries(SCHADEN_MODI).map(([k, n]) => `<button data-a="schaden" data-v="${k}" class="${schadenModus(location.search, S) === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <p class="hint">${{ aus: '<b>Aus:</b> Autos bleiben heil.', optik: '<b>Nur Optik:</b> Beulen, Kratzer und abgeplatzter Lack an der Aufprallstelle (auch beim Schrammen an Wänden), Spiegel, Stoßstangen, Heckkante und Haube können abfallen, die Scheibe springt, ab starkem Schaden raucht der Motor. Aufs Fahren wirkt sich das nicht aus. Kostet auf Grafik „Kino“ etwas Bildrate.', fahrt: '<b>Mit Fahrfolgen:</b> wie Nur Optik; auf <b>Original</b> mit 💥 Totalschaden zieht ein schwer beschädigtes Auto zur Seite und hat weniger Leistung, bei 100 % ist es ein Wrack. Sonst nur Optik.' }[schadenModus(location.search, S)]} Zurückspulen spult den Schaden mit, ein Reset auf die Fahrbahn repariert nichts – erst ein neues Rennen.</p>
      <div class="lbl">Ideallinie</div>
      ${this.lineSeg()}
      <p class="hint">${S.assist === 'original'
        ? 'Auf <b>Original</b> gibt es keine Ideallinie – die Einstellung gilt für Leicht und Mittel.'
        : 'Farbiges Band auf der Fahrbahn wie bei Forza (grün Gas, gelb Gas weg, orange bis rot bremsen – je dunkler, desto stärker –, blau Luft; berechnet aus dem Tempo-Profil): außen anfahren, innen am Scheitel, außen raus. Keile am Innenrand markieren die Scheitelpunkte. Nur die Anzeige – die Lenkhilfe bleibt gleich.'}
      Im Rennen umschalten: Knopf oben rechts, <span class="desk">Taste <b>L</b>, </span>Gamepad <b>Back</b>.</p>
      <div class="lbl">Minikarte im Rennen (Standard: 3D)</div>
      <div class="seg" data-g="karte">${[['3d', '3D'], ['2d', '2D'], ['aus', 'Aus']].map(([k, n]) => `<button data-a="karte" data-v="${k}" class="${(S.karte || '3d') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="row">${onoff('karteNord', '⬆️ Norden oben')}</div>
      <p class="hint">Kleine Karte der ganzen Strecke in der Ecke: dein Auto als roter Pfeil, Start/Ziel kariert, Checkpoints (grün = geschafft, gelb = offen), der Abschnitt bis zum nächsten Checkpoint leuchtet gelb, das Geisterauto hellblau. <b>3D</b> zeigt Höhen, Loopings, Brücken und Röhren schräg von oben, <b>2D</b> dieselbe Karte von oben. ${S.karteNord ? '<b>Norden oben:</b> die Karte steht still.' : 'Die Karte dreht mit – Fahrtrichtung ist oben.'} Antippen<span class="desk"> oder Taste <b>M</b></span> = groß/klein.</p>
      <div class="lbl">Lackfarbe</div>
      <div class="row">${PAINTS.map((p, i) => `<button data-a="paint" data-v="${i}" class="sw ${S.paint === p.color ? 'on' : ''}" style="--c:#${p.color.toString(16).padStart(6, '0')}">${p.name}</button>`).join('')}</div>
      <div class="lbl">Grafik</div>
      <div class="row">${[['auto', 'Automatisch'], ['0', 'Einfach'], ['1', 'Standard'], ['2', 'Kino']].map(([v, n]) => `<button data-a="quality" data-v="${v}" class="${String(S.quality || 'auto') === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="lbl">Bewegungsunschärfe</div>
      <div class="seg" data-g="blur">${Object.entries(BLUR_LEVELS).map(([k, L]) => `<button data-a="blur" data-v="${k}" class="${(S.blur || 'light') === k ? 'on' : ''}">${L.name}</button>`).join('')}</div>
      <p class="hint">Verwischt die Umgebung ab ~${Math.round(showKmh(80) / 10) * 10} km/h auf dem Tacho (mit Nitro stärker), das Auto bleibt scharf. Nicht auf Grafik „Einfach“ – dort nur Tempo-Streifen am Rand. Ruckelt es, schaltet die Automatik sie zuerst ab.</p>
      <p class="hint"><b>Grafik:</b> Einfach = schlank wie früher · Standard = Kino-Look fürs Handy (Licht, Farbe, Glanz, Dunst, schärferes Hochrechnen) · Kino = dazu Schattentiefe, Kantenglättung, Hitzeflimmern. Automatisch passt Auflösung und Stufe der Bildrate an.</p>`);
  }
  showHelp() {
    this.sheet('Steuerung', `
      <p><b>Handy (quer oder hochkant):</b> Fahrhilfe <i>Leicht</i>: linke/rechte Bildschirmhälfte halten zum Lenken – Gas macht das Auto. Oder in den Optionen „Lenken durch Neigen“ (hochkant: seitlich kippen oder wie ein Lenkrad drehen). Drehst du das Handy im Rennen, pausiert es kurz – weiter mit „▶ Weiter“.</p>
      <p><b>Leicht:</b> Die Hilfe hält das Auto sicher auf der Fahrbahn und lenkt einen Teil jeder Kurve. Die Ideallinie triffst du, wenn du in Kurven etwas mitlenkst – ohne Lenken driftet das Auto nach außen und verliert Zeit. Drückst du deutlich über den Rand hinaus (kurz halten), hast <b>du Vorrang</b>: Die Hilfe lässt los, du kannst die Fahrbahn verlassen und durchs Gelände fahren. Loslassen – die Hilfe blendet weich ein und führt dich sanft zurück. Deine Bremse geht immer vor. Loopings, Röhren, Korkenzieher und Sprünge lenkt weiter das Auto; vorher steht oben „… voraus – Autopilot lenkt“. Gilt für Tastatur, Gamepad, Touch und Neigen.</p>
      <p><b>Autopilot-Fahrstil</b> (Optionen bzw. Pause): <b>🔥 Brachial</b> (Standard) – der Autopilot fährt am Limit, driftet quer mit Qualm durch die Kurven, ab und zu ein Beinahe-Dreher oder ein Ausritt ins Gras; er lenkt dabei selbst, dein Lenken schiebt mit, gehalten übernimmst du. <b>🧼 Sauber</b> – wie bisher: mit Reserve, du lenkst in Kurven etwas mit.</p>
      <p><b>Mittel:</b> Du lenkst selbst – kein Zug zur Ideallinie. Das Auto hat mehr Bodenhaftung als auf Original, rutscht aber, wenn du zu schnell in die Kurve fährst. Im Looping und in der Röhre hält eine Spurhilfe die Fahrbahnmitte (oben „Looping – Spurhilfe“); deutliches Lenken schaltet sie sofort ab. Seit 04.10.2026 beschleunigt das Auto auf Mittel sanfter (Gas baut sich kurz auf, ab ~210 km/h auf dem Tacho geht es nur noch zäh weiter) – so bleibt es kontrollierbar. Vor einer Schanze steht oben das passende Absprung-Tempo (grün = passt); in der Luft zieht eine dezente Sprung-Hilfe die Landung Richtung Landerampe.</p>
      <p><i>Mittel/Original</i>: links ◀ ▶ lenken, rechts GAS und BREMSE (hochkant alle unten in einer Reihe). Bremse im Stand = Rückwärtsgang.</p>
      <p><b>🤸 Stunts in der Luft</b> (Mittel und Original, seit 18.10.2026)${ARCADE.on ? '' : ' – mit <code>?physik=alt</code> aus'}: <b>Gas</b> = Salto vorwärts, <b>Bremse</b> = Salto rückwärts, <b>◀ ▶</b> = Schraube. Was du beim Absprung schon drückst, zählt erst, wenn du es einmal loslässt – wer mit Vollgas über die Schanze fährt, fliegt ganz normal. <b>Mittel:</b> kurz <b>antippen</b> = ein ganzer Salto bzw. eine ganze Schraube (nochmal tippen = noch eine), nur wenn die Flugzeit reicht (sonst „zu spät“); die Landehilfe richtet das Auto danach aus. <b>Original:</b> <b>halten</b> = drehen, loslassen = der Schwung bleibt – Gegenrichtung fängt ab, du landest selbst. Gamepad: linker Stick vor/zurück nickt. Wände streifen kostet nur etwas Tempo, frontal einschlagen bleibt ein Crash. Landen auf dem Dach oder auf der Seite = Crash.</p>
      <p><b>★ Stunt-Punkte</b>: 1 Punkt je 0,1 s Luft (ab 0,5 s), je halbem Salto 15, je halber Schraube 20, je halbem Dreher 10${LOHN.stuntpkt ? '; Hüpfer ohne Drehung zählen halb. <b>Bauwerke</b> zählen auch: Looping ~42, Korkenzieher ~48, Röhre ~28 (je nach Tempo)' : '; ohne Drehung die Hälfte'}. Saubere Landung (alle Räder auf einmal, gerade) ×1,25${LOHN.landung ? `, <b>ruhige Hand</b> (zusätzlich ${String(LOHN.calmT).replace('.', ',')} s vor dem Aufsetzen nichts mehr verändert an Lenken, Gas, Bremse) ×${String(LOHN.calm).replace('.', ',')}` : ''}. Folgt der nächste Stunt kurz danach, wächst die <b>Kette</b> (×1,2 … ×2)${LOHN.stuntpkt ? '; Hüpfer zählen dafür nicht' : ''}. Crash-Landung: halbe Punkte, Kette vorbei. Dieselbe Figur am selben Sprung in der nächsten Runde zählt halb.${LOHN.tank && COOLDOWN.on ? ` <b>🔥 Stunts laden Nitro nach:</b> ${LOHN.tank} Punkte = eine ganze Nitro-Ladezeit. Lädt der Nitro gerade, ist er entsprechend früher bereit; ist er schon bereit, füllt sich ein Vorrat (goldener Ring um den Knopf), der beim nächsten Zünden die Ladezeit verkürzt – Vorrat voll = nach dem Ausbrennen sofort wieder bereit. Nitro zünden verlängert eine laufende Kette um ${LOHN.nitroWin} s.` : ' Die Bestzeit zählt nach Zeit.'}${LOHN.landeschub ? ` <b>🚀 Landeschub:</b> sauber gelandet nach langem Flug (ab ${String(LOHN.schub[0][0]).replace('.', ',')} s) gibt es kurz Schub – nie schneller, als die nächste Schanze verträgt.` : ''}${LOHN.schweif ? ' In der Luft zeigt der <b>Schweif</b>, was noch geht: hell = „ruhige Hand“, matt = nur noch „sauber“.' : ''}</p>
      <p><b>🗺️ Minikarte:</b> In der Ecke siehst du die ganze Strecke schräg von oben – dein Auto als roter Pfeil, gelb leuchtet der Abschnitt bis zum nächsten Checkpoint, Checkpoints grün = geschafft. Antippen<span class="desk"> oder Taste <b>M</b></span> = groß/klein; 3D, 2D, Aus und „Norden oben“ in den Optionen.</p>
      <p><b>Tastatur:</b> Pfeile oder WASD (bremsen: Pfeil runter/S), <b>Leertaste</b> Hüpfer, <b>Shift</b> oder <b>N</b> Nitro, <b>T</b> oder <b>Backspace</b> ↺ Reset auf die Strecke, <b>R</b> zurückspulen, <b>C</b> Kamera (Verfolger, Cockpit, Hubschrauber, Stoßstange, Strecke), <b>L</b> Ideallinie ein/aus, <b>Esc</b> Pause.</p>
      <p><b>Gamepad:</b> linker Stick lenken (in der Luft vor/zurück = nicken), RT/A Gas, LT/X Bremse, <b>B</b> Hüpfer, <b>RB</b> Nitro, <b>Y</b> ↺ Reset, Steuerkreuz ◀ zurückspulen, LB Kamera, Back Ideallinie, Start Pause.</p>
      <p><b>Extras 🦘 🔥</b> (${COOLDOWN.on ? `unbegrenzt, nach jedem Einsatz lädt der Knopf nach – Ring füllt sich: Hüpfer ${COOLDOWN.hop} s, Nitro ${COOLDOWN.nitro} s nach dem Ausbrennen` : 'je 1 pro Runde, an Start/Ziel wieder voll'}): <b>Hüpfer</b> – das Auto springt aus der Fahrt ~3,5 m hoch und bleibt dabei waagrecht; nur mit Bodenkontakt${HOP.frei ? ', sonst überall – auch im Looping, in der Röhre und vor der Schanze (in der Luft ist der Knopf ausgegraut)' : ', in Looping, Röhre, Korkenzieher und an Schanzen gesperrt (Knopf ausgegraut)'}. <b>Nitro</b> – ${NITRO.dur} s lang deutlich mehr Schub (+70–80 % Beschleunigung, bis ~700 km/h), danach sanft zurück. Handy: runde Knöpfe über den Daumen (links 🦘, rechts 🔥). Abschaltbar in den Optionen.</p>
      <p><b>Tacho & G-Kräfte:</b> Der Tacho ist ein <i>Show-Tacho</i> – langsame Tempi zeigt er größer (echte 40 km/h stehen als ~${Math.round(showKmh(40))}), ab 250 km/h zeigt er genau. Auf der Wiese (echt höchstens 30 km/h) steht deshalb ~${Math.round(showKmh(30) / 5) * 5}. Das G-Meter (Cockpit, Replay, Highlights) zeigt die Kräfte aufs Auto: Punkt = Kurve/Bremsen/Gas, Zahl = gesamt, „max“ = Spitze der Runde.</p>
      <p><b>Crash:</b> Standardmäßig kein Totalschaden – das Auto steht sofort wieder auf der Fahrbahn vor dem Stunt, mit Schwung, und du bekommst <b>+${PENALTY} s</b> auf die Zeit. Klappt ein Stunt mehrmals nicht, wirst du dahinter gesetzt (auch dann je +${PENALTY} s). Wer es hart mag: Optionen → <b>💥 Totalschaden</b> (Wrack wie im Original).</p>
      <p><b>↺ Reset</b> (Knopf oben rechts, alle Stufen, seit 25.10.2026): ein Tipp, und das Auto steht sofort wieder mitten auf der Fahrbahn, in Fahrtrichtung und mit Schwung – vor einem Stunt ein Stück davor mit dem passenden Anlauftempo. Kostet wie ein Crash <b>+${PENALTY} s</b>, bringt also nie Zeit; wer neben der Fahrbahn ist, kommt an die Stelle zurück, an der er sie verlassen hat. Praktisch, wenn du feststeckst, falsch herum stehst oder dich verfahren hast.</p>
      <p><b>⏪ Zurückspulen</b> (Leicht/Mittel; Taste R, Gamepad Steuerkreuz ◀ oder im Pause-Menü): 3 s zurück, um einen Crash zu vermeiden. Ohne Totalschaden läuft die Uhr dabei weiter – es kostet die Zeit, die du neu fährst, aber keine Strafe.</p>
      <p><b>Ziel:</b> Alle Checkpoints der Reihe nach, dann über die Ziellinie. Bestzeiten und Geisterautos gibt es auf <i>Mittel</i> und <i>Original</i>, getrennt je Fahrhilfe und Totalschaden-Einstellung. Auf <i>Leicht</i> wird nur deine Zeit notiert (die letzten 5 je Strecke, mit Datum) – ohne Bestzeit und Geisterauto. Nach der Ziellinie läuft eine kurze <b>Zielshow</b> mit Feuerwerk (bei Bestzeit golden), das Auto rollt aus – Antippen überspringt.</p>
      <p><b>Abkürzen</b> lohnt nicht (alle Stufen): Wer quer durchs Gelände Strecke spart, wird an die Stelle zurückgesetzt, an der er die Fahrbahn verlassen hat – die Uhr läuft weiter. Herumfahren im Gelände ist erlaubt; wer sich zu weit entfernt, sieht „Zurück zur Strecke – oder ↺ Reset“ und wird nach einigen Sekunden zurückgesetzt.</p>`);
  }
  showCredits() {
    this.sheet('Credits', `
      <p><b>Stuntbahn</b> – ein Stunt-Rennspiel als Hommage an die Klassiker der frühen 90er. Eigener Code, eigene Strecken-Bausteine.</p>
      <p><b>Auto:</b> „Fictional supercar – V12 Goblin“ von <b>Olli Teittinen (ollitei)</b>, Lizenz <b>CC-BY 4.0</b>, sketchfab.com/3d-models/fictional-supercar-v12-goblin-0a20e49ad5774d778567cb5c3f345786 (für das Spiel optimiert: Materialien umgewandelt, Geometrie vereinfacht).</p>
      <p><b>Himmel & Licht:</b> „Kloofendal 48d Partly Cloudy (Pure Sky)“ von Greg Zaal & Jarod Guest – Poly Haven, CC0.</p>
      <p><b>Texturen (Poly Haven, CC0):</b> Asphalt 02, Concrete Floor 02, Metal Plate (Rob Tuytel) · Leafy Grass, Gravel Concrete 03 (Charlotte Baglioni) · Fir Tree 01 (Rob Tuytel, Rico Cilliers) → daraus zusammengesetzte Baumkarten.</p>
      <p><b>Umgebung (Poly Haven, CC0):</b> Tree Small 02 (Rico Cilliers) · Island Tree 01, Celandine 01, Grass Medium 01, Dandelion 01 (Rob Tuytel, Rico Cilliers) · Searsia Lucida (James Ray Cock, Jenelle van Heerden) · Rock Moss Set 01 (Kless Gyzen) · Gravel Floor 02 (Jenelle van Heerden, Dimitrios Savva). Werbebanner zeigen erfundene Marken.</p>
      <p><b>Landschaften (seit 04.10.2026):</b> Himmel von Poly Haven (CC0): Qwantani Afternoon, Qwantani Late Afternoon (Greg Zaal, Jarod Guest) · Pizzo Pernice (Andreas Mischok, Jarod Guest) · Kloofendal 38d Partly Cloudy (Greg Zaal, Jarod Guest) · Autumn Field, Snow Field (Jarod Guest, Sergej Majboroda). Böden und Fels von ambientCG (CC0): Ground 097, Grass 001/004, Scattered Leaves 009, Snow 010 A, Rock 029/051/058. Pflanzen von Poly Haven (CC0): Quiver Tree 01/02, Wild Rooibos Bush, Cheiridopsis Succulent (James Ray Cock, Dario Barresi, Jenelle van Heerden, Rico Cilliers) · Jacaranda Tree, Island Tree 02/03, Pachira Aquatica 01, Fir Sapling Medium (Rob Tuytel, Rico Cilliers) · Shrub 02 (Rico Cilliers). Palmen, Tribünen, Bauten, Ballons, Zeppelin, Fernkulisse: eigene Arbeit. Alle Marken auf Fahnen und Tafeln sind erfunden.</p>
      <p><b>Wetter, Tageszeit, Zuschauer (seit 09.10.2026):</b> 3D-Zuschauer, Tribünen-Bauformen, Event-Gelände (Zelte, Foodtrucks, Riesenrad, Hüpfburg, Strandbar, Hütte), Startampel, Rennleitung, Leinwand, Regen, Schnee, Nachthimmel, Flutlicht, Laternen und Lichterketten: eigene Arbeit (im Spiel erzeugt). Regengeräusch: synthetisch erzeugt.</p>
      <p><b>Tier-Zuschauer und Zieljubel-Stunt (seit 26.10.2026):</b> Bärchen, Häschen, Füchse, Pinguine, Kätzchen und Kühe (3D-Figuren, Tribünen-Karten, Fan-Cam-Ohren) sowie der Stunt nach der Ziellinie: eigene Arbeit (im Spiel erzeugt).</p>
      <p><b>Neue Grafik (seit 03.12.2026, Knopf „✨ Neue Grafik“):</b> Der Zeichner – Renderer, Shader, Himmel, Wetter, Gelände, Wald und Automodelle – stammt aus <b>Fast &amp; Fable</b> von <b>Chris Benjaminsen</b>, compo.tv/w/fast-fable (Fassung 10, Spielversion 1.151), als Remix mit Verweis auf das Werk. Strecke, Physik, Steuerung, Kamera, Oberfläche und Ton bleiben Stuntbahn.</p>
      <p><b>Technik:</b> three.js (MIT). Online-Mehrspieler: Trystero (MIT, Dan Motzenbecker), noble-secp256k1 (MIT, Paul Miller), MQTT.js (MIT). Physik, Strecken, Generator, Ton: eigener Code.</p>
      <p>Build ${this.app.build}</p>`);
  }
  // ---------- Rennen ----------
  showHud(race, env) {
    this.env = env;
    this.lastClip = null;
    document.body.dataset.mode = 'race';
    this.show(null);
    $('#hud').classList.add('show');
    $('#replayui').classList.remove('show');
    const A = ASSISTS[this.store.settings.assist];
    $('#hud .assistTag').textContent = A.icon + ' ' + A.name;
    this.lineChanged();
    this.hudBest(race, env);
    $('#hud .pen').textContent = '';
    $('#hud .sp').textContent = ''; this._sp = 0; this._lv = ''; $('#stuntpop').className = '';
    this._pen = 0;
    this._x = null;
    $('#hud').classList.toggle('noextras', !race.extrasOn);
    this._karteDirty = true;   // n39
    this.wipe(false);
    this.setTouchMode(true);
    this.lastCd = null;
  }
  // Leicht: keine Bestzeit, stattdessen die letzte Zeit auf dieser Strecke
  hudBest(race, env) {
    const k = this.store.settings.assist;
    if (race.online) { const o = this.store.onlineBest && this.store.onlineBest(env.meta.key); $('#hud .best').textContent = o ? 'Online-Beste ' + fmtTime(o.t) : ''; return; }   // n35: eigene Liste
    if (k === 'easy') { const l = this.store.timesFor(env.meta.key)[0]; $('#hud .best').textContent = l ? 'Zuletzt ' + fmtTime(l.t) : ''; return; }
    const b = this.store.bestFor(env.meta.key, k, race.wreckOn, undefined, !!race.mitGegnern);   // n34: Liste „mit Gegnern“
    $('#hud .best').textContent = b ? 'Beste ' + fmtTime(b.time) : '';
  }
  hud(race, env, ghost) {
    // Spielspaß n2: Fahrtwind-Streifen am Bildrand, solange Nitro bzw. ein Schub brennt
    if (SCH.nitro) {
      const fw = race.state === 'running' && (race.nitroT >= 0 || (race.lb && race.lb.t < race.lb.dur));
      if (fw !== this._fw) { this._fw = fw; let E = this._fwE; if (!E) { E = this._fwE = document.createElement('div'); E.id = 'fahrtwind'; document.body.appendChild(E); } E.className = fw ? 'an' : ''; }
    }
    // Hinweis-Zeile: Stunt-Ansage (Leicht: „Looping voraus – Autopilot lenkt“) bzw. „Zurück zur Strecke – oder ↺ Reset“
    const hd = race.state === 'running' && race.hud ? race.hud : null, ht = hd ? hd.text : '';
    if (ht !== this._hint) {
      this._hint = ht;
      const E = $('#hud .hint2');
      if (ht) E.textContent = (hd.kind === 'stunt' ? '🤖 ' : hd.kind === 'brake' ? '▼ ' : hd.kind === 'lane' ? '🛣️ ' : '') + ht;
      E.className = 'hint2' + (ht ? ' show ' + hd.kind : '');
    }
    const t = race.state === 'countdown' ? 0 : race.time;
    if (this._ht !== Math.floor(t * 20)) {
      this._ht = Math.floor(t * 20);
      $('#hud .time').textContent = fmtTime(t);
      // Show-Tacho (n24, core/showspeed.js): langsame Tempi größer, ab 250 km/h echt
      const kmh = Math.round(Math.abs(showKmhMs(race.car.onGround > 0 ? race.car.fwdSpeed() : race.car.speed())));   // n37: im Flug Bahntempo (Salto)
      $('#hud .speed b').textContent = kmh;
      $('#hud .gear').textContent = race.car.fwdSpeed() < -0.5 && race.car.onGround > 0 ? 'R' : race.car.gear;   // n37: im Salto nicht „R“
      $('#hud .cp').textContent = race.cps.length ? `CP ${Math.min(race.cpNext, race.cps.length)}/${race.cps.length}` : '';
    }
    // Extras-Knöpfe: bereit / lädt nach (Ring füllt sich, seit 15.10.) / verbraucht (alte Regel, grau) / gerade gesperrt
    // (grau) / Nitro brennt (Ring = Restzeit)
    const X = race.xstate();
    const hs = X.hop === 'off' ? 'off' : X.hop === 'empty' ? 'empty' : X.hop === 'cool' ? 'cool' : X.hop && X.hop !== 'wait' ? 'lock' : 'ok';
    const key = hs + '|' + X.nitro + '|' + (X.nitro === 'on' ? Math.round(X.left * 40) : 0) + '|' + (hs === 'cool' ? Math.round(X.ph * 40) + ':' + Math.ceil(X.sh) : 0) + '|' + (X.nitro === 'cool' ? Math.round(X.pn * 40) + ':' + Math.ceil(X.sn) : 0) + '|' + Math.round((X.bank || 0) * 40);
    if (key !== this._x) {
      this._x = key;
      const H = $('#hud .xb.hop'), N = $('#hud .xb.nitro');
      H.className = 'xb hop ' + hs + (H.classList.contains('glow') ? ' glow' : '') + (H.classList.contains('press') ? ' press' : '');
      N.className = 'xb nitro ' + X.nitro + (X.bank > 0.004 ? ' bank' : '') + (X.bank >= 0.999 ? ' full' : '') + (N.classList.contains('glow') ? ' glow' : '') + (N.classList.contains('press') ? ' press' : '');
      N.style.setProperty('--b', (X.bank || 0).toFixed(3));   // n38: Vorrat aus Stunts (goldener Außenring)
      N.style.setProperty('--p', X.nitro === 'on' ? X.left.toFixed(3) : X.nitro === 'cool' ? X.pn.toFixed(3) : '0');
      H.style.setProperty('--p', hs === 'cool' ? X.ph.toFixed(3) : '0');
      H.dataset.s = hs === 'cool' ? Math.max(1, Math.ceil(X.sh)) : ''; N.dataset.s = X.nitro === 'cool' ? Math.max(1, Math.ceil(X.sn)) : '';
      H.setAttribute('aria-disabled', hs === 'ok' ? 'false' : 'true');
      N.setAttribute('aria-disabled', X.nitro === 'ok' ? 'false' : 'true');
    }
    // n37 Stunt-Punkte: Summe unter der Zeit, im Flug live Luftzeit + Drehungen (ab 0,5 s)
    const ST = race.stunts;
    if (ST && this._sp !== ST.total) { this._sp = ST.total; $('#hud .sp').textContent = ST.total ? `★ ${ST.total} Stunt-Punkte` : ''; }
    const lv = ST && ST.live();
    const lk = lv && lv.t >= 0.5 ? `${Math.floor(lv.t * 10)}|${lv.flips}|${lv.rolls}|${lv.spins}` : '';
    if (lk !== this._lv) {
      this._lv = lk;
      const P = $('#stuntpop');
      if (lk) {
        const fig = [[lv.flips, 'Salto'], [lv.rolls, 'Schraube'], [lv.spins, 'Dreher']].filter(([h]) => h).map(([h, n]) => `${h % 2 ? (h > 1 ? (h - 1) / 2 + ' ½' : '½') : h / 2 + '×'} ${n}`).join(' · ');
        P.className = 'show live'; P.innerHTML = `<b>✈ ${lv.t.toFixed(1).replace('.', ',')} s</b><span>${fig}</span>`;
        clearTimeout(this._spT);
      } else if (P.classList.contains('live')) P.className = '';
    }
    // n38 Etappe 4 Drift-Turbo-Meter (oben links unter der Zeit): füllt sich im Drift, rechte Hälfte rot = jetzt Bremse antippen
    const D = race.dturbo, dk = LOHN.driftturbo === 1 && D && D.on ? (D.over ? 'x' : Math.round(D.m * 40)) : '';
    if (dk !== this._dk) {
      this._dk = dk;
      const E = $('#hud .dtm');
      E.className = 'dtm' + (dk === '' ? '' : ' on') + (dk === 'x' ? ' over' : D && D.m >= 0.5 && dk !== 'x' ? ' red' : '');
      E.style.setProperty('--m', dk === '' || dk === 'x' ? '0' : D.m.toFixed(3));
    }
    if (this._pen !== race.penalties) {
      this._pen = race.penalties;
      $('#hud .pen').textContent = race.penalties ? `inkl. +${race.penalties * PENALTY} s Strafe` : '';
    }
    if (race.state === 'countdown') {
      const n = Math.ceil(race.countdown);
      if (n !== this.lastCd && n <= 3 && n > 0) { this.lastCd = n; this.big(String(n), 'count', 800); }
    }
  }
  event(e, race) {
    if (e.type === 'go') { this.big('LOS!', 'go', 800); if (race && race.sternZiel) { clearTimeout(this._stT); this._stT = setTimeout(() => this.toast('⭐ Ziel: ohne Crash ins Ziel', 2200), 900); } }
    else if (e.type === 'sternweg') { clearTimeout(this._stT); this._stT = setTimeout(() => this.toast('☆ Stern „Ohne Crash“ verloren', 1800), 1500); }
    else if (e.type === 'mut') this.big(`⭐ MUT-TOR +${e.pts}<small>🔥 Schub${e.nitroNow ? ' · Nitro bereit' : ''}</small>`, 'cp', 1100);
    else if (e.type === 'checkpoint') {
      // n38 Zwischenzeit: Abstand zur Bestfahrt (blau schneller, rot langsamer), Banner etwas länger
      const dd = e.d != null && LOHN.zwischen ? `<b class="dt ${e.d < 0 ? 'fast' : 'slow'}">${fmtDelta(e.d)}</b>` : '';
      // Stunt-Anzeige (darüber) weg, solange das Banner steht – sie liegen sonst übereinander
      const P = $('#stuntpop'); if (P.classList.contains('show') && !P.classList.contains('live')) P.className = '';
      this.big(`Checkpoint ${e.n}/${e.of}<small>${fmtTime(e.t)}${dd}</small>`, 'cp', dd ? 1600 : 1100);
      this._cpUntil = performance.now() + (dd ? 1600 : 1100);
    }
    else if (e.type === 'crash' && e.penalty) { this.big(`+${e.penalty} s<small>💥 ${e.reason}</small>`, 'pen', 1600); this.wipe(true); }
    else if (e.type === 'crash') this.big(`💥 ${e.reason}`, 'crash', 1400);
    else if (e.type === 'rewind') { this.toast(e.keepClock ? '⏪ Zurückgespult – Uhr läuft weiter' : '⏪ Zurückgespult'); if (e.keepClock) this.flash(); }
    // n41 Reset-Knopf: „+5 s ↺ Reset“, Aufblitzen wie beim Crash; Knopf kurz gedimmt (Doppeltipp-Schutz RESET_GAP)
    else if (e.type === 'mreset') {
      this.big(`+${e.penalty} s<small>↺ Reset</small>`, 'pen', 1300); this.wipe(true);
      const B = $('#hud [data-a=reset]'); B.classList.add('cool'); clearTimeout(this._rst); this._rst = setTimeout(() => B.classList.remove('cool'), RESET_GAP * 1000);
    }
    else if (e.type === 'reset') { this.wipe(false); if (!race.wreckOn) return; this.toast('Zurück auf die Strecke'); }
    else if (e.type === 'skip') { this.wipe(false); this.toast('⏭ Stelle übersprungen', 1800); }
    else if (e.type === 'shortcut') { this.wipe(false); this.big('Abkürzung ↺<small>zurück an die Stelle, wo du die Strecke verlassen hast</small>', 'crash', 1800); }
    else if (e.type === 'nitro') this.big('🔥 NITRO', 'nitro', 900);
    else if (e.type === 'stunt') {
      // n37: abgerechneter Sprung – Figur, Luftzeit/Landung/Kette, Punkte (2,2 s)
      const T = stuntText(e), P = $('#stuntpop');
      // n38: was der Stunt dem Nitro gebracht hat
      const sec = (e.nitroSec || 0).toFixed(1).replace('.', ',');
      const nx = e.nitroNow ? '🔥 Nitro sofort bereit!' : e.nitroSec >= 0.05 ? (e.nitroFull ? '🔥 Nitro-Vorrat voll' : race.charges.nitro || race.nitroT >= 0 ? `🔥 +${sec} s Nitro-Vorrat` : `🔥 lädt ${sec} s schneller`) : '';
      const sb = e.schub ? `🚀 Landeschub${e.schub > 1 ? ' ×' + e.schub : ''}` : '';   // n38 Etappe 2 (Stufe)
      const ex = [nx, sb].filter(Boolean).join(' · ');
      const html = `<b>${T.head}</b><span>${T.sub}</span><i>${T.pts}</i>${ex ? `<em>${ex}</em>` : ''}`, cls = 'show ' + (e.landing || '') + (e.calm ? ' calm' : '');
      // steht gerade ein Checkpoint-Banner, erst danach zeigen (n38)
      const wait = Math.max(0, (this._cpUntil || 0) - performance.now());
      this._lv = 'x'; clearTimeout(this._spT); clearTimeout(this._spW);
      const show = () => { P.className = cls; P.innerHTML = html; this._spT = setTimeout(() => { if (!P.classList.contains('live')) P.className = ''; }, 2200); };
      if (wait > 0) this._spW = setTimeout(show, wait); else show();
    } else if (e.type === 'dturbo') this.toast(e.pts ? `💨 Drift lädt Nitro ${e.sec.toFixed(1).replace('.', ',')} s schneller` : `💨 Drift-Turbo${e.n > 1 ? ' ×' + e.n : ''}${e.u > 0.8 ? ' – perfekt!' : ''}`, 900);
    else if (e.type === 'trickno') this.toast(e.axis === 'p' ? '🤸 Zu spät für einen Salto' : '🤸 Zu spät für eine Schraube', 1100);
    else if (e.type === 'refill') {
      this.toast('🦘 🔥 wieder voll');
      for (const b of document.querySelectorAll('#hud .xb')) { b.classList.remove('glow'); void b.offsetWidth; b.classList.add('glow'); }
      clearTimeout(this._gt); this._gt = setTimeout(() => { for (const b of document.querySelectorAll('#hud .xb')) b.classList.remove('glow'); this._x = null; }, 1300);
    } else if (e.type === 'xready') {
      // Abklingzeit vorbei: nur der eine Knopf leuchtet kurz auf (kein Text, kommt oft)
      const b = $('#hud .xb.' + e.k);
      if (b) { b.classList.remove('glow'); void b.offsetWidth; b.classList.add('glow'); clearTimeout(b._gt); b._gt = setTimeout(() => { b.classList.remove('glow'); this._x = null; }, 1300); }
    } else if (e.type === 'xdenied') {
      const sec = e.left > 0 ? ` – noch ${Math.max(1, Math.ceil(e.left))} s` : '';
      const T = {
        empty: e.k === 'hop' ? '🦘 Hüpfer verbraucht – an Start/Ziel wieder voll' : '🔥 Nitro verbraucht – an Start/Ziel wieder voll',
        cool: e.k === 'hop' ? `🦘 Hüpfer lädt nach${sec}` : `🔥 Nitro lädt nach${sec}`,
        lock: '🦘 Nicht in Looping, Röhre, Korkenzieher oder an der Schanze', air: '🦘 Hüpfer nur mit Bodenkontakt', roof: '🦘 Zu wenig Platz nach oben', tilt: '🦘 Fahrbahn zu schräg',
      };
      if (T[e.why]) this.toast(T[e.why], 1600);
    }
  }
  // Nitro-Effekt über dem Bild (Tempo-Streifen statt teurer Bewegungsunschärfe), 0 … 1
  // lines: reine Tempo-Streifen ohne Nitro-Glut (Grafik „Einfach“ statt Bewegungsunschärfe), 0 … 1
  boost(level, lines = 0) {
    const v = Math.max(level > 0.01 ? Math.round(level * 20) / 20 : 0, lines > 0.02 ? Math.round(lines * 20) / 20 : 0);
    const pure = level <= 0.01 && v > 0;
    if (v === this._boost && pure === this._pure) return;
    this._boost = v; this._pure = pure;
    const B = $('#boostfx');
    B.style.opacity = (v * 0.85).toFixed(2);
    B.classList.toggle('on', v > 0);
    B.classList.toggle('pure', pure);
  }
  // Fahrhilfe im Rennen gewechselt: HUD + Touch-Modus anpassen
  assistChanged() {
    const k = this.store.settings.assist, A = ASSISTS[k];
    $('#hud .assistTag').textContent = A.icon + ' ' + A.name;
    this.lineChanged();
    if (document.body.dataset.mode === 'race') { this.setTouchMode(true); if (window.__game && window.__game.race) this.hudBest(window.__game.race, this.env); }
  }
  // Auswahl „Ideallinie“ (Optionen + Pause); auf Original ausgegraut
  lineSeg() {
    const S = this.store.settings, off = S.assist === 'original';
    return `<div class="seg${off ? ' dis' : ''}" data-g="line">${Object.entries(LINE_LEVELS).map(([k, L]) => `<button data-a="line" data-v="${k}" class="${S.line === k ? 'on' : ''}"${off ? ' disabled' : ''}>${L.name}</button>`).join('')}</div>`;
  }
  // HUD-Knopf: auf Original weg, sonst „an/aus“ nach aktueller Stufe
  lineChanged() {
    const S = this.store.settings, B = $('#hud [data-a=linetoggle]');
    B.style.display = S.assist === 'original' ? 'none' : '';
    B.classList.toggle('off', S.line === 'off');
    B.setAttribute('aria-pressed', S.line === 'off' ? 'false' : 'true');
  }
  // Fahrstil-Knöpfe (n25): Brachial / Sauber
  fahrstilSeg() {
    const cur = FAHRSTIL_URL || this.store.settings.fahrstil || 'brachial';
    return `<div class="seg" data-g="fahrstil">${Object.entries(FAHRSTILE).map(([k, n]) => `<button data-a="fahrstil" data-v="${k}" class="${cur === k ? 'on' : ''}">${k === 'brachial' ? '🔥' : '🧼'} ${n}</button>`).join('')}</div>`;
  }
  showPause(on) {
    if (!on) { this.show(null); return; }
    const S = this.store.settings;
    $('#pause').innerHTML = `<div class="card"><h2>Pause</h2>
      <button class="big go" data-a="resume">▶ Weiter</button>
      <div class="lbl">Fahrhilfe (wirkt sofort)</div>
      <div class="seg">${Object.entries(ASSISTS).map(([k, A]) => `<button data-a="assist" data-v="${k}" class="${S.assist === k ? 'on' : ''}">${A.icon} ${A.name}</button>`).join('')}</div>
      ${S.assist === 'easy' ? `<div class="lbl">Autopilot-Fahrstil</div>${this.fahrstilSeg()}` : ''}
      <div class="lbl">Ideallinie${S.assist === 'original' ? ' (nicht auf Original)' : ''}</div>
      ${this.lineSeg()}
      <div class="lbl">🎬 Action-Momente</div>
      ${this.actionSeg()}
      <div class="row">${S.assist !== 'original' ? '<button data-a="prewind">⏪ 3 s zurückspulen</button>' : ''}<button data-a="preset">↺ Reset (+${PENALTY} s)</button></div>
      <div class="row"><button data-a="restart">🔁 Neustart</button><button data-a="menu">☰ Menü</button></div></div>`;
    this.show('pause');
  }
  showResult(race, res, env) {
    this.lastRace = race; this.lastRes = res; this.env = env;
    document.body.dataset.mode = 'result';
    this.setTouchMode(false);
    $('#hud').classList.remove('show');
    $('#replayui').classList.remove('show');
    const A = ASSISTS[race.assistKey];
    this.wipe(false);
    // Spielspaß n2: „Ohne Crash“-Stern (stern.js)
    let stern = '';
    if (race.sternZiel) {
      if (race.sternOk && !res.ab) { const m = sternMerken(env.meta.key, race.assistKey); stern = `<div class="rstern ok">⭐ Ohne Crash geschafft!${m.neu ? ' Neuer Stern' : ''} · ${m.gesamt} ⭐ gesammelt</div>`; }
      else if (race.sternOk) stern = '<div class="rstern ok">⭐ Ohne Crash geschafft!</div>';
      else stern = '<div class="rstern">☆ Stern verpasst – schaffst du es ohne Crash?</div>';
    }
    const pen = race.penalties ? `<div class="rpen">💥 ${race.penalties} Strafe${race.penalties > 1 ? 'n' : ''} × ${PENALTY} s = +${race.penalties * PENALTY} s</div>` : (race.wreckOn || race.sternZiel ? '' : '<div class="rpen ok">✨ Ohne Crash – keine Strafzeit</div>');
    // Leicht (n15): keine Bestzeit-Wertung – „Deine Zeit“ und die letzten Zeiten auf dieser Strecke
    // A/B-Vergleich per URL (n21): keine Wertung
    const best = res.easy ? this.timesHtml(res.list, true) : res.ab ? '<div class="prev">A/B-Vergleich (Link-Zusatz) – keine Bestzeit</div>' : res.isBest ? '<div class="rec">🏆 Neue Bestzeit!</div>' : (res.prev ? `<div class="prev">Bestzeit ${fmtTime(res.prev)} (${(res.time - res.prev >= 0 ? '+' : '') + (res.time - res.prev).toFixed(2).replace('.', ',')} s)</div>` : '');
    // n28 Deko: Zeit springt herein, Glanz läuft einmal darüber (Bestzeit golden); ?deko=n28 (bis 0.21.1 ?deko=0) und „Bewegung reduzieren“ ohne
    const dk = new URLSearchParams(location.search).get('deko') !== 'n28' ? ` deko${res.isBest && !res.ab && !res.easy ? ' gold' : ''}` : '';
    // n34: mit Gegnern Platz in der Überschrift und Zieltabelle (Feld abgeschlossen: Übrige hochgerechnet)
    const GS = this.a && this.a.gegnerStand ? this.a.gegnerStand() : null, gMe = GS ? GS.find((e) => e.spieler) : null;
    $('#result').innerHTML = `<div class="card${dk}"><h2>🏁 ${gMe ? (gMe.platz === 1 ? '🏆 Sieg!' : `Platz ${gMe.platz} von ${GS.length}`) : 'Ziel!'}</h2>${res.easy ? '<div class="ryour">Deine Zeit</div>' : ''}
      <div class="rtw">${SCH.sieg && (res.isBest && !res.ab && !res.easy || (gMe && gMe.platz === 1) || (race.sternZiel && race.sternOk)) ? '<i class="rstrahl"></i>' : ''}<div class="rtime">${fmtTime(res.time)}</div></div>${pen}${stern}${best}${GS ? this.gegnerTabelle(GS) + (res.easy ? '' : '<div class="gnote">Bestzeiten-Liste „mit Gegnern“</div>') + (this.a.gegnerGummi && this.a.gegnerGummi() ? '<div class="gnote">🪢 Gegner blieben in deiner Nähe (Gummiband) – deine Zeit zählt normal</div>' : '') : ''}
      <div class="rmeta">${A.icon} ${A.name} · ${race.wreckOn ? '💥 Totalschaden an' : 'Totalschaden aus'} · ${race.extrasOn ? (race.cdMode ? `Extras: 🦘 ${race.used.hop}× 🔥 ${race.used.nitro}×` : `Extras: 🦘 ${race.used.hop ? '✓' : '–'} 🔥 ${race.used.nitro ? '✓' : '–'}`) : 'ohne Extras'} · ${env.meta.name} (${env.meta.key}) · Crashs ${race.crashes}${race.rewinds ? ' · Rückspulen ' + race.rewinds : ''}</div>
      <div class="row"><button class="big go" data-a="retry">🔁 Nochmal</button><button data-a="replay">📼 Replay</button>${race.film ? '<button data-a="cine">🎬 Highlights</button>' : ''}</div>
      <div class="row">${race.film && clipMime() ? (this.lastClip ? `<button data-a="clipshare">📤 Video (${(this.lastClip.blob.size / 1e6).toFixed(1).replace('.', ',')} MB)</button>` : '<button data-a="cliprec">🎥 Als Video</button>') : ''}<button data-a="next">🎲 Neue Strecke</button><button data-a="menu">☰ Menü</button></div>
      ${this.splitTable(race)}
      ${race.stunts && race.stunts.total ? `<div class="rmeta rstunt">★ ${race.stunts.total} Stunt-Punkte · ${race.stunts.n} Stunt${race.stunts.n > 1 ? 's' : ''}${race.stunts.maxLinks > 1 ? ` · längste Kette ${race.stunts.maxLinks}` : ''}${race.lohn && race.lohn.sec >= 0.1 ? ` · 🔥 Nitro ${race.lohn.sec.toFixed(1).replace('.', ',')} s früher bereit` : ''}</div>` : ''}</div>`;
    this.show('result');
  }
  // n38 Zwischenzeiten im Ziel: je Abschnitt (bis CP 1, CP 2, …, Ziel) die Zeit und der Abstand zum selben Abschnitt der
  // Bestfahrt; nur mit Vergleichsfahrt (alte Bestzeiten ohne Zwischenzeiten: nichts)
  splitTable(race) {
    if (!LOHN.zwischen || !race.splitRef || race.splits.length !== race.cps.length || !race.cps.length) return '';
    const S = sectorDeltas(race.splits, race.finalTime, race.splitRef);
    if (S.some((x) => x.d == null)) return '';
    const head = S.map((_, i) => `<th>${i < S.length - 1 ? 'CP ' + (i + 1) : 'Ziel'}</th>`).join('');
    const tt = S.map((x) => `<td>${x.t.toFixed(2).replace('.', ',')}</td>`).join('');
    const dd = S.map((x) => `<td class="${x.d < -0.005 ? 'fast' : x.d > 0.005 ? 'slow' : ''}">${fmtDelta(x.d)}</td>`).join('');
    return `<table class="splits"><tr><th></th>${head}</tr><tr><th>Abschnitt</th>${tt}</tr><tr><th>zur Bestfahrt</th>${dd}</tr></table>`;
  }
  showReplay(replay) {
    this.replay = replay;
    document.body.dataset.mode = 'replay';
    this.show(null);
    $('#hud').classList.remove('show');
    const R = $('#replayui');
    R.classList.add('show');
    this._rpen = 0; this._rsec = 0; this._rtxt = '';
    $('.btns', R).innerHTML = [['chase', '🚗 Ver&shy;folger'], ['cockpit', '🏁 Cockpit'], ['far', '🚁 Hub&shy;schrauber'], ['track', '📹 Strecke'], ['bumper', '🎯 Stoß&shy;stange'], ['tv', '📺 TV-Kamera']]
      .map(([m, n]) => { const [ic, ...w] = n.split(' '); return `<button data-a="rcam" data-v="${m}"><i>${ic}</i> <span>${w.join(' ')}</span></button>`; }).join('')
      + '<button data-a="rplay" aria-label="Pause/Weiter">⏯</button><button data-a="rslow" aria-label="Zeitlupe">🐢</button><button data-a="rend" aria-label="Replay beenden">✕</button>';
    this.replayCamMark('chase');
  }
  // ---------- Zielshow (n27) ----------
  // Zeit groß in der Mitte (Bestzeit golden), darunter Bestzeit/Deine Zeit, Hinweis „Antippen“; Touch-Tasten weg
  showShow(race, res) {
    this._zT0 = performance.now();
    document.body.dataset.mode = 'show';
    this.setTouchMode(false);
    $('#hud').classList.remove('show');
    this.wipe(false);
    const Z = $('#zshow');
    Z.querySelector('.ztime').textContent = '🏁 ' + fmtTime(res.time);
    Z.querySelector('.zsub').textContent = res.easy ? 'Deine Zeit' : res.ab ? 'A/B-Vergleich' : res.isBest ? '🏆 Neue Bestzeit!' : res.prev ? `Bestzeit ${fmtTime(res.prev)}` : '';
    Z.classList.toggle('best', !!res.isBest && !res.ab);
    Z.classList.remove('on'); Z.classList.add('show');
    requestAnimationFrame(() => Z.classList.add('on'));
  }
  hideShow() { const Z = $('#zshow'); Z.classList.remove('show', 'on'); }
  // n42: Zielzeit-Anzeige und Highlight-Leiste einmal unsichtbar setzen (Schrift 78 px fett-kursiv, Emoji): der erste Text-Satz
  // kostete beim Zieldurchgang ~40 ms (Mac, CPU ×4) – jetzt im Menü
  textVorwaermen() {
    const Z = $('#zshow'), C = $('#cine');
    if (!Z || Z.classList.contains('show')) return;
    const merk = [Z.querySelector('.ztime').textContent, Z.querySelector('.zsub').textContent];
    Z.style.visibility = 'hidden'; Z.classList.add('show', 'on', 'best');
    Z.querySelector('.ztime').textContent = '🏁 1:23.45'; Z.querySelector('.zsub').textContent = '🏆 Neue Bestzeit! Bestzeit 0:59.08 · Deine Zeit';
    if (C && !C.classList.contains('show')) { C.style.visibility = 'hidden'; C.classList.add('show'); }
    void Z.offsetWidth; void Z.querySelector('.ztime').getBoundingClientRect(); if (C) void C.offsetWidth;
    Z.querySelector('.ztime').textContent = merk[0]; Z.querySelector('.zsub').textContent = merk[1];
    Z.classList.remove('show', 'on', 'best'); Z.style.visibility = '';
    if (C && C.style.visibility === 'hidden') { C.classList.remove('show'); C.style.visibility = ''; }
  }
  // ---------- Kino-Replay (n18) ----------
  showCine(c) {
    this.cineObj = c; this._cineT0 = performance.now(); this._capClip = -1;
    document.body.dataset.mode = 'cine';
    this.show(null);
    this.setTouchMode(false);
    $('#hud').classList.remove('show');
    $('#replayui').classList.remove('show');
    this.wipe(false);
    const C = $('#cine');
    C.querySelector('.cap').className = 'cap';
    C.querySelector('.ctag').textContent = c.rec ? '● REC · Highlights' : '🎬 Highlights';
    C.classList.toggle('rec', !!c.rec);
    this._capShow = 0; this._capText = '';
    C.classList.add('show');
    requestAnimationFrame(() => C.classList.add('on'));   // Balken fahren ein
  }
  // Einblendung fürs Video (cliprec.js): Text und Deckkraft wie im CSS (0,35 s ein, 2,8 s stehen, 0,35 s aus)
  capState() {
    const t = (performance.now() - (this._capShow || 0)) / 1000;
    const a = !this._capShow ? 0 : t < 0.35 ? t / 0.35 : t < 2.8 ? 1 : Math.max(0, 1 - (t - 2.8) / 0.35);
    const gw = this._gmw && this.gview.shown ? { cv: this.gview.cv, x: this._gmw.x - this._gmw.d / 2, y: this._gmw.y - this._gmw.d / 2, w: this._gmw.d, h: this._gmw.d * (this._gmw.speed ? 1.32 : 1) } : null;
    return { text: this._capText, a, fin: this._capFin, center: innerHeight > innerWidth, gm: gw, fan: this._fanOn ? this.fanCv : null };
  }
  hideCine() { const C = $('#cine'); C.classList.remove('show', 'on'); const W = $('#wipe'); W.style.opacity = '0'; W.style.background = ''; this.cineObj = null; }
  // je Bild: Fortschritt, Einblendung zum Beginn der Zeitlupe, kurze Abblende an den Schnitten
  cineHud(c) {
    const P = c.player, C = $('#cine');
    const pr = (P.progress() * 100).toFixed(1) + '%';
    if (pr !== this._cpr) { this._cpr = pr; C.querySelector('.cbar i').style.width = pr; }
    const cl = P.clip;
    if (cl && P.ci !== this._capClip && P.t >= cl.c0 - 0.35) {
      this._capClip = P.ci;
      const E = C.querySelector('.cap');
      E.textContent = cl.kind === 'finish' && c.res ? `🏁 Ziel · ${fmtTime(c.res.time)}` : cl.label;
      E.className = 'cap'; void E.offsetWidth; E.className = 'cap show' + (cl.kind === 'finish' ? ' fin' : '');
      this._capShow = performance.now(); this._capText = E.textContent; this._capFin = cl.kind === 'finish';
      clearTimeout(this._capT); this._capT = setTimeout(() => { E.className = 'cap'; }, 2800);
    }
    // Schwarzblende: 0,15 s vor/nach jedem Clip-Wechsel (Filmzeit, aus der Aufzeichnungszeit des Clips grob geschätzt)
    // n27: nur bei Übergang „fade“ (Weißblitz und Reißschwenk machen main.js/cinecam.js)
    const nx = cl ? c.film.clips[P.ci + 1] : null, fadeIn = !cl || !cl.trans || cl.trans === 'fade', fadeOut = nx && (!nx.trans || nx.trans === 'fade');
    const W = $('#wipe'), a = cl ? Math.max(0, fadeIn ? 1 - (P.t - cl.a) / 0.12 : 0, fadeOut ? 1 - (cl.b - P.t) / 0.1 : 0) : 0;
    W.style.transition = 'none'; W.style.background = '#000'; W.style.opacity = a > 0 ? Math.min(0.85, a).toFixed(2) : '0';
  }
  // n36 Action-Momente: Kino-Balken (alle Stufen), ohne Kino-Look (css) dazu Weißblitz, Vignette und Tempo-Streifen im DOM.
  // a = act.out ({ white, vig, radial, bars, … }) oder null; DOM nur bei Änderung anfassen
  actionFx(a, css) {
    const r = (x) => Math.round(x * 50) / 50;
    const k = a ? `${r(a.bars)}|${css ? `${r(a.white)}|${r(a.vig)}|${r(a.radial * 8)}` : ''}` : '';
    if (k === this._actK) return;
    this._actK = k;
    const E = $('#actfx'), kreis = !!(a && a.bars > 0.5);
    if (kreis !== !!document.body.dataset.actkreis) { if (kreis) document.body.dataset.actkreis = '1'; else delete document.body.dataset.actkreis; }
    if (!a) { E.classList.remove('on'); return; }
    E.classList.add('on');
    E.style.setProperty('--bars', r(a.bars));
    E.style.setProperty('--flash', css ? r(a.white) : 0);
    E.style.setProperty('--vig', css ? r(a.vig * 1.6) : 0);
    E.style.setProperty('--lines', css ? r(Math.min(1, a.radial * 12)) : 0);
  }
  // n27: Weißblitz ohne Kino-Look (Grafik Einfach: CSS statt Shader) und Zuschauer-Silhouetten der Fan-Cam
  cineFx(white, fan, css) {
    if (css && white > 0.01) { const W = $('#wipe'); W.style.transition = 'none'; W.style.background = '#fff'; W.style.opacity = white.toFixed(2); this._wWhite = true; }
    else if (this._wWhite) { this._wWhite = false; const W = $('#wipe'); W.style.background = '#000'; }
    const C = $('#cine .fanfg');
    if (!fan) { if (this._fanOn) { C.style.display = 'none'; this._fanOn = false; } return; }
    const w = Math.round(innerWidth / 2), h = Math.round(innerHeight / 2);
    if (C.width !== w || C.height !== h) { C.width = w; C.height = h; }
    C.style.display = 'block'; this._fanOn = true;
    this.fanCv = C;
    drawFans(C, performance.now() / 1000, innerHeight > innerWidth);
  }
  replayCam(m) { window.__game.cam(m); this.replayCamMark(m); }
  replayCamMark(m) { for (const b of document.querySelectorAll('#replayui [data-a=rcam]')) b.classList.toggle('on', b.dataset.v === m); }
  replayHud(r) {
    $('#replayui .bar i').style.width = (100 * r.t / r.duration).toFixed(1) + '%';
    // Schnitt beim Fahrbahn-Reset: Überblendung statt Sprung
    const W = $('#wipe'), f = r.fade();
    W.style.transition = 'none'; W.style.opacity = f > 0 ? Math.min(1, f * 1.4).toFixed(2) : '0';
    const P = r.penaltiesSoFar();
    if (P.n > (this._rpen ?? 0)) this.big(`+${P.sec - (this._rsec || 0)} s<small>Strafe</small>`, 'pen', 1200);
    this._rpen = P.n; this._rsec = P.sec;
    const txt = `⏱ ${fmtTime(r.raceTime())}${P.n ? ` · 💥 ${P.n}× +${PENALTY} s` : ''}`;
    if (txt !== this._rtxt) { this._rtxt = txt; $('#replayui .rinfo').textContent = txt; }
  }
  // Cockpit-Instrumente (n15): „full“ / „compact“ (Gang als Schild zwischen den Rundinstrumenten) /
  // „hud“ (keine Rundinstrumente, digitales Tempo im HUD) – per data-cpi für das CSS
  cockpitMode(px, gear) {
    const B = document.body, m = px ? px.mode : 'full';
    if (B.dataset.cpi !== m) B.dataset.cpi = m;
    if (m !== 'compact') return;
    const G = $('#cpgear'), [x, y, d] = px.gear, k = x.toFixed(0) + '|' + y.toFixed(0) + '|' + d.toFixed(0);
    if (this._cpk !== k) { this._cpk = k; Object.assign(G.style, { left: x + 'px', top: y + 'px', width: d + 'px', height: d + 'px', fontSize: (d * 0.6).toFixed(0) + 'px' }); }
    if (G.textContent !== String(gear)) G.textContent = String(gear);
  }
  // ---------- G-Kräfte (n24) ----------
  // dezente Zahl neben dem Tempo im HUD (Verfolger, Cockpit ohne Rundinstrumente); g = angezeigte G oder null (aus)
  hudG(g) {
    const t = g == null || !G_ON ? '' : g.toFixed(1).replace('.', ',') + ' G';
    if (t === this._hg) return;
    this._hg = t;
    const E = $('#hud .gf'); E.textContent = t; E.classList.toggle('hi', g != null && g >= 4);
  }
  // rundes G-Meter: where = null (aus) | { x, y, d, speed } in CSS-Pixeln; s = gState, kmh = angezeigte km/h
  gmeter(where, s, kmh, dt) {
    const V = this.gview;
    if (!where || !G_ON || this.screen) { V.show(false); this._gmw = null; return; }
    V.place(where.x, where.y, where.d, !!where.speed);
    V.show(true);
    this._gmw = where;
    V.draw(s, where.speed ? kmh : null, dt);
  }
  gmeterCut() { this.gview.cut(); }
  // Lage der Einblendung im Replay (oben links unter der sicheren Kante) bzw. im Kino-Replay (quer: unten rechts über
  // dem Kino-Balken, gegenüber der Einblendung links; hoch: oben rechts – der Knopf „Überspringen“ sitzt dort unten)
  gmeterSpot(kind) {
    const W = innerWidth, H = innerHeight, ck = kind + '|' + W + '|' + H;
    if (this._gsk === ck && (this.app.frames & 31)) return this._gsv;
    this._gsk = ck;
    return (this._gsv = this._gmSpot(kind, W, H));
  }
  _gmSpot(kind, W, H) {
    const cs = getComputedStyle(document.body);
    const v = (n) => parseFloat(cs.getPropertyValue(n)) || 0, sat = v('--sat'), sar = v('--sar'), sal = v('--sal');
    const d = Math.round(Math.max(64, Math.min(96, Math.min(W, H) * 0.2)));
    if (kind === 'cine') {
      if (H > W) return { x: W - Math.max(12, sar) - d / 2, y: Math.max(12, sat) + 8 + d / 2, d, speed: true };
      const bar = Math.max(0.085 * H, (H - W / 2.39) / 2);
      return { x: W - Math.max(16, sar + 6) - d / 2, y: H - bar - 12 - d * 1.32 + d / 2, d, speed: true };
    }
    return { x: Math.max(14, sal + 6) + d / 2, y: Math.max(12, sat) + 8 + d / 2, d, speed: true };
  }
  // ---------- Touch ----------
  isTouchDevice() { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; }
  // Gestenleiste/Home-Indikator unten in CSS-Pixeln (safe-area, per Mess-Element aufgelöst)
  safeBottom() {
    if (!this._sab) { this._sab = h('div'); this._sab.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;height:0;padding-bottom:var(--sab)'; document.body.appendChild(this._sab); }
    return parseFloat(getComputedStyle(this._sab).paddingBottom) || 0;
  }
  // Alle Finger als losgelassen werten (Drehen, App im Hintergrund) – keine hängenden Eingaben
  releaseTouch() {
    this.touchIds.clear();
    if (this._touchUpdate) this._touchUpdate();
  }
  setTouchMode(on) {
    const T = $('#touch');
    const touchDev = this.isTouchDevice();
    const easy = this.store.settings.assist === 'easy';
    T.className = on && touchDev ? (easy ? 'show halves' : 'show pads') : '';
    document.body.dataset.touch = on && touchDev ? (easy ? 'halves' : 'pads') : 'none';
    if (on && this.store.settings.tilt) T.classList.add('tilt');
    if (!on) this.touchIds.clear();
    if (this._touchUpdate) this._touchUpdate();
  }
  initTouch() {
    const T = $('#touch');
    const update = () => {
      const t = window.__touchState || (window.__touchState = { steer: 0, throttle: 0, brake: 0, active: false });
      let L = 0, R = 0, G = 0, B = 0;
      for (const v of this.touchIds.values()) { if (v === 'L') L = 1; if (v === 'R') R = 1; if (v === 'G') G = 1; if (v === 'B') B = 1; }
      t.steer = R - L; t.throttle = G; t.brake = B; t.active = this.touchIds.size > 0;
      for (const el of T.querySelectorAll('[data-t]')) el.classList.toggle('down', [...this.touchIds.values()].includes(el.dataset.t));
      if (this.a.input) Object.assign(this.a.input.touch, t);
    };
    const zoneAt = (x, y) => {
      if (T.classList.contains('halves')) return x < innerWidth / 2 ? 'L' : 'R';
      const el = document.elementFromPoint(x, y);
      const z = el && el.closest && el.closest('#touch [data-t]');
      return z ? z.dataset.t : null;
    };
    T.addEventListener('pointerdown', (e) => {
      const z = zoneAt(e.clientX, e.clientY);
      if (z) { this.touchIds.set(e.pointerId, z); try { T.setPointerCapture(e.pointerId); } catch { /* synthetisch/alt */ } }
      update(); e.preventDefault();
    });
    T.addEventListener('pointermove', (e) => { if (!this.touchIds.has(e.pointerId)) return; const z = zoneAt(e.clientX, e.clientY); if (z) this.touchIds.set(e.pointerId, z); update(); });
    const up = (e) => { this.touchIds.delete(e.pointerId); update(); };
    T.addEventListener('pointerup', up); T.addEventListener('pointercancel', up); T.addEventListener('lostpointercapture', up);
    this._touchUpdate = update;
    addEventListener('blur', () => this.releaseTouch());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseTouch(); });
  }
}

// Fan-Cam (n27): Köpfe, Schultern und erhobene Arme (eins mit Handy) als unscharfe Silhouetten im Vordergrund, wippen
// leicht – nur Formen, keine Bilder. Auf halber Auflösung gezeichnet (CSS streckt), unten zwischen den Kino-Balken
function drawFans(C, t, hoch) {
  const g = C.getContext('2d'), W = C.width, H = C.height;
  g.clearRect(0, 0, W, H);
  const bar = hoch ? 0 : Math.max(0.085 * H, (H - W / 2.39) / 2), base = H - bar + 6, s = Math.min(W, H) * (hoch ? 0.2 : 0.27);
  g.save();
  g.filter = `blur(${Math.max(2, s * 0.05).toFixed(1)}px)`;
  g.fillStyle = 'rgba(8,10,14,0.9)';
  const heads = hoch ? [[0.12, 0.95, 0], [0.86, 1.05, 1.3]] : [[0.07, 1.0, 0], [0.24, 0.85, 2.1], [0.9, 1.1, 1.3]];
  for (const [fx, k, ph] of heads) {
    const x = fx * W, b = Math.sin(t * 2.2 + ph) * s * 0.03, r = s * 0.3 * k, y = base - s * 0.62 * k + b;
    g.beginPath(); g.ellipse(x, y, r * 0.85, r, 0, 0, Math.PI * 2); g.fill();
    fanOhren(g, x, y, r, fx);   // n40: Tier-Ohren
    g.beginPath(); g.ellipse(x, base + s * 0.25 * k + b, r * 2.3, s * 0.62 * k, 0, Math.PI, 0); g.fill();
  }
  // erhobene Arme mit Händen (jubeln)
  g.lineCap = 'round'; g.strokeStyle = 'rgba(8,10,14,0.9)'; g.lineWidth = s * 0.2;
  for (const [fx, ph, lean] of hoch ? [[0.7, 0.4, 1]] : [[0.17, 0.4, -1], [0.79, 1.7, 1]]) {
    const x0 = fx * W, y0 = base + s * 0.05, w = Math.sin(t * 4.2 + ph) * s * 0.12;
    const hx = x0 + lean * s * 0.18 + w, hy = base - s * 1.45 + Math.abs(w) * 0.4;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + lean * s * 0.25, base - s * 0.7, hx, hy); g.stroke();
    g.beginPath(); g.ellipse(hx, hy - s * 0.1, s * 0.13, s * 0.17, lean * 0.3, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
