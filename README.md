# Maktspelets webbsida

Den här grenen är webbsidan för Maktspelet på GitHub Pages. Den publiceras från roten av grenen `gh-pages`.

- `index.html`, `stil.css`, `regler.js`, `favicon.svg` och `typsnitt/` är själva webbsidan. Redigera dem här.
- `bilder/` är skärmbilderna från `docs/images/` i spelets kod.
- `spela/` är webbversionen av spelet: bara Stockholmsbörsen, ett spelår och ingen sparning.
- `.nojekyll` gör att GitHub Pages visar filerna som de är.

`bilder/` och `spela/` uppdateras vid varje release med `bash scripts/uppdatera-webbsida.sh` från spelets kod på `main`.

Spelets kod finns i grenarna `main` och `develop`.
