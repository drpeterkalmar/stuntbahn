a2_tools – Hilfsskripte zu A2_road_mesh.md (nur lesend; Original ws.min.js bleibt unveraendert)
  python3 apply_hooks.py          -> schreibt ws.ffx.min.js (KOPIE mit FFX-Prelude + Hooks H1,H2,H4,H5,H6) hierher
  node --max-old-space-size=600 verify_hooks.js orig|A|B   -> Zahlen wie in A2 §8 (A: cuts+Loop, B: Bump)
  node probe_road.js              -> te()-Statistik;   node probe_chunk.js 9 3 17 -> Chunk-Statik/Materialien
Laufzeit je ~10-30 s, RSS ~70-210 MB.
