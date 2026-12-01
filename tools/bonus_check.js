/* Im Treiber ausführen (tools/t.sh "$(cat tools/bonus_check.js)"): fährt den Spieler im Zeitraffer über Hügel, durch
   Looping und Korkenzieher und meldet, welche Bonus-Einblendungen das Spiel dabei auslöst. */
(() => {
  var out = { build: typeof FFbon };
  if ("function" == typeof bonus && !window.__b0) {
    window.__b0 = bonus;
    window.bonus = function (n, t) {
      (window.__bl = window.__bl || []).push([n, t, +Ih(G.P).toFixed(0)]);
      return window.__b0.apply(this, arguments);
    };
  }
  var run = function (s, v, sec) {
    window.__bl = [];
    __ff.teleport(s, v, 0, 1);
    __ff.autopilot(1);
    __ff.vhold(v);
    __ff.sim(sec, 1 / 120);
    __ff.vhold(null);
    return { s: +Ih(G.P).toFixed(0), v: +G.P.v.toFixed(1), ay: +(G.P.ay || 0).toFixed(2), bonus: window.__bl.slice() };
  };
  __ff.cam();
  __ff.pause(0);
  out.huegel = run(5262, 40, 3.2);
  out.looping = run(5440, 36, 5);
  out.korkenzieher = run(5630, 36, 5);
  out.huegel_langsam = run(5262, 7, 9);
  __ff.pause(1);
  return out;
})()
