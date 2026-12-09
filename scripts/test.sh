#!/bin/sh
# Testaa annetun commitin puhtaan viennin Docker-kontissa.
# Sama skripti palvelee push-koukkua ja käsin ajettua tarkistusta.
set -eu
ROOT=$(git rev-parse --show-toplevel)
REV=${1:-HEAD}
WORK="$ROOT/.test-run"
rm -rf "$WORK"
mkdir -p "$WORK"
git -C "$ROOT" archive "$REV" | tar -x -C "$WORK"
docker run --rm -v "$WORK":/app -w /app node:24-alpine \
  sh -c "npm ci --no-audit --no-fund && npm test && npm run build"
rm -rf "$WORK"
