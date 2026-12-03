#!/bin/bash
# ff/proto/S1/fotos_rog.sh – Probe S1 auf dem rog (Grafikkarte) fotografieren und die Fotos hierher holen.
# Ablauf: Stand von origin/sb2 auf dem rog holen (eigener Klon %USERPROFILE%\dev\stuntbahn-sb2), dort bauen (build.mjs erzeugt den
# klassik-Export selbst), mit shots.py alle Ansichten aus EINEM Seitenaufbau fotografieren, Fotos + Bericht per scp zurück.
# Aufruf (im Arbeitsbaum, nach commit + push):  ff/proto/S1/fotos_rog.sh [Ansichten] [Endung] [Query]
#   Ansichten Standard start,kurve,stunt,oben; Endung z. B. _v3 (Dateien ff/shots/s1_<ansicht><endung>.png); Query z. B. "look=3"
set -euo pipefail
VIEWS=${1:-start,kurve,stunt,oben}
SUF=${2:-}
QRY=${3:-}
ROOT=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
mkdir -p "$ROOT/ff/shots"
if ! timeout 25 ssh -o BatchMode=yes -o ConnectTimeout=15 rog 'hostname' >/dev/null 2>&1; then
  echo "rog nicht erreichbar (tailscale status: $(tailscale status 2>/dev/null | grep -i ' rog ' | tr -s ' ' | cut -c1-120))" >&2
  exit 2
fi
HEAD=$(git -C "$ROOT" rev-parse --short HEAD)
echo "lokal $HEAD (muss gepusht sein)"
# leere Argumente nicht übergeben (Windows PowerShell lässt '' bei externen Programmen weg -> argparse-Fehler)
EXTRA=""
[ -n "$SUF" ] && EXTRA="$EXTRA --suffix $SUF"
[ -n "$QRY" ] && EXTRA="$EXTRA --query '$QRY'"
timeout 900 ssh -o BatchMode=yes rog "cd \$env:USERPROFILE\\dev\\stuntbahn-sb2; git fetch -q origin; git reset -q --hard origin/sb2; git log --oneline -1; node ff/proto/S1/build.mjs | Select-Object -Last 1; python ff/proto/S1/shots.py --views $VIEWS --frames 120 --prefix ff/shots/s1_ --timeout 220$EXTRA 2>&1"
for v in ${VIEWS//,/ }; do scp -q "rog:dev/stuntbahn-sb2/ff/shots/s1_${v}${SUF}.png" "$ROOT/ff/shots/" || echo "fehlt: s1_${v}${SUF}.png"; done
scp -q "rog:dev/stuntbahn-sb2/ff/shots/s1_bericht${SUF}.json" "$ROOT/ff/shots/" || true
ls -la "$ROOT"/ff/shots/s1_*"${SUF}".* 2>/dev/null
