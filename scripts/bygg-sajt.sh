#!/usr/bin/env bash
# Bygger webbsidan till en mapp: sidan i site/, skärmbilderna i docs/images/ och webbversionen av spelet från dist-webb/ under spela/.
# Används av .github/workflows/pages.yml. Lokalt: npm run build:webb && bash scripts/bygg-sajt.sh dist-sajt
set -euo pipefail
ut="${1:?Ange en utmapp, till exempel dist-sajt}"
rot="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "$ut"
mkdir -p "$ut/bilder"
cp -r "$rot/site/." "$ut/"
cp "$rot"/docs/images/*.png "$ut/bilder/"
if [ -f "$rot/dist-webb/index.html" ]; then
  mkdir -p "$ut/spela"
  cp -r "$rot/dist-webb/." "$ut/spela/"
else
  echo "Varning: dist-webb/ saknas, så spelet kommer inte med. Kör npm run build:webb först." >&2
fi
touch "$ut/.nojekyll"
echo "Webbsidan byggd i $ut"
