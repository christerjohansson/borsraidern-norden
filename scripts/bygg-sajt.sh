#!/usr/bin/env bash
# Bygger webbsidan till en mapp: sidan i site/ och skärmbilderna i docs/images/.
# Används av .github/workflows/pages.yml. Lokalt: bash scripts/bygg-sajt.sh dist-sajt
set -euo pipefail
ut="${1:?Ange en utmapp, till exempel dist-sajt}"
rot="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "$ut"
mkdir -p "$ut/bilder"
cp -r "$rot/site/." "$ut/"
cp "$rot"/docs/images/*.png "$ut/bilder/"
touch "$ut/.nojekyll"
echo "Webbsidan byggd i $ut"
