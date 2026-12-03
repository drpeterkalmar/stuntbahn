#!/bin/bash
# ff/proto/S2/fahrt_rog.sh – Probe S2 „fahrbar“: Testfahrt im ff-Modus auf dem rog (Grafikkarte), Fotos + Bericht hierher holen.
# Ablauf: rog erreichbar? → dort origin/sb2 holen (eigener Klon %USERPROFILE%\dev\stuntbahn-sb2), F&F-Seite bauen
# (ff/proto/S2/build.mjs, ohne Node-Probe), ff/proto/S2/fahrt.py (klassik-Autopilot, Fotos Start/6 s/15 s), per scp zurück.
# IMMER über die GPU-Sperre starten (ein Grafik-Lauf zur selben Zeit):
#   /home/hermes/.hermes/profiles/fable/rogwait/rog-gpu bash ff/proto/S2/fahrt_rog.sh [Endung] [Query] [Zeiten]
#   Endung z. B. _v1 (Dateien ff/shots/s2_<name><endung>.png), Query Standard „ffscale=0.6&ffq=3&fffps=30“, Zeiten „start,6,15“
set -euo pipefail
SUF=${1:-}
QRY=${2:-ffscale=0.6&ffq=3&fffps=30}
ZEITEN=${3:-start,6,15}
ROOT=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
mkdir -p "$ROOT/ff/shots"
if ! timeout 25 ssh -o BatchMode=yes -o ConnectTimeout=15 rog 'hostname' >/dev/null 2>&1; then
  echo "rog nicht erreichbar (tailscale status: $(tailscale status 2>/dev/null | grep -i ' rog ' | tr -s ' ' | cut -c1-120))" >&2
  exit 2
fi
echo "lokal $(git -C "$ROOT" rev-parse --short HEAD) (muss gepusht sein)"
EXTRA=""
[ -n "$SUF" ] && EXTRA="$EXTRA --suffix $SUF"
timeout 330 ssh -o BatchMode=yes rog "cd \$env:USERPROFILE\\dev\\stuntbahn-sb2; git fetch -q origin; git reset -q --hard origin/sb2; git log --oneline -1; node ff/proto/S2/build.mjs --ohne-probe | Select-Object -Last 1; python ff/proto/S2/fahrt.py --prefix ff/shots/s2_ --zeiten $ZEITEN --query '$QRY'$EXTRA 2>&1" || echo "rog-Lauf endete mit Fehler $?"
for f in $(ssh -o BatchMode=yes rog "cd \$env:USERPROFILE\\dev\\stuntbahn-sb2\\ff\\shots; Get-ChildItem s2_*$SUF.png,s2_*${SUF}_ff.png,s2_*${SUF}_ui.png,s2_bericht$SUF.json -ErrorAction SilentlyContinue | ForEach-Object { \$_.Name }" | tr -d '\r' | sort -u); do
  scp -q "rog:dev/stuntbahn-sb2/ff/shots/$f" "$ROOT/ff/shots/" || echo "fehlt: $f"
done
ls -la "$ROOT"/ff/shots/s2_* 2>/dev/null | tail -20
