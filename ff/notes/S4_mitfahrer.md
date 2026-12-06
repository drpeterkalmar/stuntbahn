# S4a – Mitfahrer, Geist, Minikarte, Kameras im F&F-Bild (`?ff=1`)

Stand 06.12.2026, Branch `sb2`. Kennzeichnung wie S1–S3: **[belegt: Lauf …]** = ein Node- oder Browser-Lauf hat die Zahl
ausgegeben; **[belegt: Foto …]** = Foto angesehen; **[abgeleitet]** = aus dem Code gelesen, nicht ausgeführt; **[ungeprüft]** = Code
vorhanden, nie gelaufen. Auftrag: `pedidos/sb2_s4_mitfahrer_effekte.md` (nur S4a; S4b Effekte ist ein eigener Auftrag).

## 1. Ergebnis in Kürze

(wird am Ende der Etappe gefüllt)

## 2. Bauform

```
render() (main.js, unverändert): gegnerVis.sync/syncReplay, ghost.sync, karteTick … setzen wie bisher car.root / ghostVis.root
drawFrame → ffm.bild(o) (ffmodus.js):
   Spieler wie S3 + mitfahrerQuellen(): je sichtbarem gegnerVis-Auto Lage aus car.root (= dieselbe Interpolation samt
   Arcade-Drift, mit der klassik es darstellt), Räder aus der Physik (Rennen/Online) bzw. keine (Replay); Geist aus ghostVis.root
   → ffmitfahrer.js Mitfahrer.bilde: die 7 nächsten zur Kamera, koerper/raeder aus ffmathe.js (wie beim Spieler),
     Aussehen je Fahrer fest (Name → Modell, Lack = klassik-Lack), Geist: Modell des Spielers, Geister-Lack, fade 0,42, shadow 0
   → S3.frame({… cars}) im iframe; s4.js setzt an den movers des Geists fd/gz (Durchgang vc.stf des Originals)
   danach ffm.karte(karte, ui.karte): klassik malt die Minikarte wie bisher in #c; #c liegt über dem iframe, clip-path = Karte
```

## 3. Teil 1 – Gegner und Online-Autos

(folgt)

## 4. Teil 2 – Geisterauto

(folgt)

## 5. Teil 3 – Minikarte

(folgt)

## 6. Teil 4 – Kameras und Abläufe

(folgt)

## 7. Teil 5 – Ideallinie

(folgt)

## 8. Offen und bekannte Mängel

(folgt)

## 9. Bedienung, Schalter, Dateien

(folgt)
