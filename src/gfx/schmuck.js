// Spielspaß n2 – Grafik verschönern (Peter 28.11.2026: „die Grafik überall verschönern“, ressourcenschonend, KEIN Filter über
// alles, sondern echte Details an Gelände, Modellen, Licht). Alles im Spiel erzeugt (0 KB Download), keine neuen Draw-Calls im
// Gelände (Zusätze im vorhandenen Boden-/Straßen-/Baum-Shader), teure Teile nur nah und nicht auf „Einfach“ bzw. bei
// „Deko sparsam“ der Automatik (tDekoK = 0).
//   ?deko=0      = Look wie 0.21.1 (alle Verschönerungen von n2 aus; n28-Deko bleibt)
//   ?deko=n28    = zusätzlich ohne n28-Deko (was bis 0.21.1 ?deko=0 hieß: Wolken, Vögel, Teilchen, Bremslichter …)
//   ?dekoaus=a,b = einzelne n2-Verschönerungen aus (Namen siehe SCH), zum Zerlegen von Messungen
const Q = globalThis.location ? new URLSearchParams(globalThis.location.search) : new URLSearchParams();
const D = Q.get('deko');
export const DEKO2 = D !== '0' && D !== 'n28';
const AUS = new Set((Q.get('dekoaus') || '').split(',').filter(Boolean));
const an = (k) => DEKO2 && !AUS.has(k);
export const SCH = {
  rasen: an('rasen'),         // Mähstreifen + Halmkörnung nah an der Strecke (Boden-Shader)
  wind: an('wind'),           // Windböen wandern als helle Wellen über die Wiese (Boden-Shader, Zeit)
  hang: an('hang'),           // Hänge: zur Sonne warm, abgewandt kühl (Boden-Shader)
  kante: an('kante'),         // Asphalt: Staub-/Sandsaum an den Fahrbahnkanten (Straßen-Shader)
  krone: an('krone'),         // Baumkronen: sonnige Oberseite, schattiger Fuß (Baum-Shader)
  konfetti: an('konfetti'),   // Konfetti als Papierstreifen mit Glanz statt Quadraten (Zielshow)
  cpfx: an('cpfx'),           // Checkpoint: goldener Funkenkranz + Licht-Puls am Bildrand
  nitro: an('nitro'),         // Nitro/Schub: Fahrtwind-Streifen am Bildrand
  sieg: an('sieg'),           // Ergebnis: Strahlenkranz hinter der Zeit (Bestzeit/Sieg golden)
  landung: an('landung'),     // Landung nach Sprung: Staubring + Kamerastoß
};
// „Bewegung reduzieren“ des Systems: keine Streifen/Strahlen-Animation, kein Kamerastoß
export const REDUCED2 = !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);

// Geteilte Uniforms der Shader-Zusätze. dkOn = (rasen, wind, hang, kante), dkOn2 = (krone, 0, 0, 0); dkSun = Sonnenrichtung (Welt)
let V3 = null, V4 = null;
export function schmuckUniforms(THREE) {
  if (!V3) {
    V3 = { value: new THREE.Vector3(0.45, 0.55, 0.7).normalize() };
    V4 = { value: new THREE.Vector4(+SCH.rasen, +SCH.wind, +SCH.hang, +SCH.kante) };
    schmuckUniforms.U = { dkSun: V3, dkOn: V4, dkOn2: { value: new THREE.Vector4(+SCH.krone, 0, 0, 0) } };
  }
  return schmuckUniforms.U;
}
export function setSchmuckSun(dir) { if (V3 && dir) V3.value.copy(dir).normalize(); }
