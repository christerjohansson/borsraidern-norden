#!/usr/bin/env bash
# Uppdaterar webbsidan i grenen gh-pages vid en release: bygger webbversionen av spelet
# och lägger den under spela/, och kopierar skärmbilderna från docs/images/ till bilder/.
# Själva webbsidan (index.html, stil.css …) redigeras direkt i gh-pages.
# GitHub Actions kör skriptet med --push när en versionstagg ligger på main (se .github/workflows/windows.yml),
# så ingen behöver pusha gh-pages för hand. Utan --push görs bara en lokal commit, för att prova.
set -euo pipefail
push=false
[ "${1:-}" = "--push" ] && push=true
rot="$(cd "$(dirname "$0")/.." && pwd)"
cd "$rot"
git rev-parse --verify --quiet gh-pages >/dev/null || { echo "Grenen gh-pages saknas. Hämta den först: git fetch origin gh-pages:gh-pages" >&2; exit 1; }

npm run build:webb

wt="$(mktemp -d)"
trap 'git -C "$rot" worktree remove --force "$wt" 2>/dev/null || true' EXIT
git worktree add --quiet "$wt" gh-pages

rm -rf "$wt/spela" "$wt/bilder"
mkdir -p "$wt/spela" "$wt/bilder"
cp -r "$rot/dist-webb/." "$wt/spela/"
cp "$rot"/docs/images/*.png "$wt/bilder/"
touch "$wt/.nojekyll"

version="$(git describe --tags --always)"
git -C "$wt" add -A
if git -C "$wt" diff --cached --quiet; then
  echo "Webbsidan är redan aktuell."
else
  git -C "$wt" commit --quiet -m "chore: demospelet och skärmbilderna från $version"
  echo "gh-pages uppdaterad från $version."
fi
if $push; then
  git -C "$wt" push origin gh-pages
fi
