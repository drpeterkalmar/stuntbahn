#!/bin/bash
# t.sh <js-ausdruck>  – kurzer Aufruf des Treibers (Port 8700)
cd "$(dirname "$0")/.." && timeout ${T:-300} python3 tools/c.py 8700 eval "$1"
