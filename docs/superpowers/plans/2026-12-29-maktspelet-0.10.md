# Maktspelet 0.10.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Byt namn till Maktspelet med slogan, rätta de uppskjutna felen från 0.9.0 och leverera ett Windows-program (Python + pywebview) byggt i GitHub Actions.

**Architecture:** Namnbytet är synliga texter, dokument och lagringsnycklar (med läsning av de gamla). Windows-programmet är en liten Python-startare som serverar `dist/` på en fast lokal port i ett WebView2-fönster och packas med PyInstaller på `windows-latest` när en tagg pushas.

**Tech Stack:** Vite/TypeScript/Preact/Vitest (befintligt), Python 3.12, pywebview 6, PyInstaller, pytest, GitHub Actions.

**Spec:** Användarens beslut i chatten 2026-12-29 (ingen separat spec): namn *Maktspelet*, slogan *Makt kostar. Vad är du beredd att betala?*, repot byter namn till `christerjohansson/maktspelet`, exe = spela själv + ansluta till spelrum, moddar i spelrum ingår inte, uppskjutna fel M10, M9 (spelarlista i klassiskt tema) och M11 rättas.

## Global Constraints

- Inga Math.random/Date i motorn; enspelarreferensen `5VWTYMD3` (tests/engine/multiplayer-reference.ts) ska vara oförändrad.
- Svenska Conventional Commits; git-identitet Christer Johansson <christer.johansson@stenungsund.nu>; ingen push.
- Format-id `maktspelet-modd`, `maktspelet-resultat`, startkodsprefix `MS1-` och IndexedDB-namnet `maktspelet` behålls (kompatibilitet med befintliga filer, koder och sparade spel).
- Temanyckeln blir `maktspelet-tema`; `maktspelet-tema` läses om den nya saknas.
- Historiska planer/specar under docs/superpowers ändras inte.
- Windows-programmet: fast port 42017, lagring i `%APPDATA%\Maktspelet`, en fil `Maktspelet.exe`.

## Review Focus

- Två elever i ett rum: en raider-AI ska reagera på bud från vilken elev som helst, inte bara den första.
- Lärarens dator byter IP efter start: nya adressen ska godtas utan omstart; främmande Host ska fortfarande nekas.
- Uppgradering: en spelare som valt klassiskt tema i 0.9 ska behålla det.
- Exe: .js måste serveras som JavaScript även när Windows-registret säger text/plain; andra start när porten är upptagen ska ge ett begripligt besked.
- Exe: att ansluta till ett spelrum navigerar fönstret till lärarens server och ska fungera.

---

### Task 1: AI reagerar på alla människor (M10)

**Files:** Modify `src/engine/ai.ts`; Test `tests/engine/multiplayer.test.ts`

- [ ] Test `raider bjuder över på bud från den andra eleven`: värld med två människor (`createWorld(cfg, seeds, [p, e2])`), raider med aggression 1 och ≥10 % i målbolaget, öppet bud från `e2`; `decide` ger ett `offer` med högre pris. Kör, se FAIL.
- [ ] I `decide`: loopa raiderlogiken över `w.players.filter(p => p.isHuman)` i spelarordning; för en människa exakt samma rng-anrop som i dag.
- [ ] Kör testet (PASS) och referensen (`5VWTYMD3`). Commit `fix: motspelarna reagerar på alla elever i spelrummet`.

### Task 2: Tillåtna värdnamn följer nätverket (M11)

**Files:** Modify `src/server/http.ts`; Test `tests/worker/server-lan.test.ts`

- [ ] Test `ny LAN-adress godtas utan omstart`: `startRoomServer({ ..., hosts: () => set })` där `set` byts efter start; begäran med nya Host ger 200, okänd Host 403. Se FAIL.
- [ ] `startRoomServer` tar `hosts?: () => Set<string>` (standard `() => allowedHosts(natverk)`), läses om högst var 5:e sekund (cachad med tidsstämpel från `Date.now()` – servern, inte motorn).
- [ ] PASS; ta bort raden om omstart i lärarhandledningens felsökning. Commit `fix: spelrummet godtar lärardatorns nya adress utan omstart`.

### Task 3: Spelarlista i klassiskt tema (M9)

**Files:** Modify `src/ui/App.tsx` (klassisk layout), ev. ny `src/ui/RoomRoster.tsx` delad med `src/ui/modern/Shell.tsx`; Test `tests/ui/multiplayer.test.tsx`

- [ ] Test `klassiskt tema visar Spelare i rummet`: vy med två spelare och `online`, tema klassisk → rubriken och båda namnen syns. FAIL.
- [ ] Bryt ut rosterkomponenten och använd den i båda teman. PASS. Commit `fix: spelarlistan i det klassiska temat`.

### Task 4: Namnbyte till Maktspelet med slogan

**Files:** `index.html`, `package.json`(+lock) `name: maktspelet`, `src/ui/**` (synliga namn, `NewGame`/start med slogan, `Saves.tsx` filnamn `maktspelet-dag-N.json`, sessionStorage-nycklar `maktspelet-plats`/`maktspelet-larare`), `src/main.tsx` + `App.tsx` temanyckel, `server/main.ts` utskrift, `README.md`, `docs/HANDBOK.md`, `docs/LARARHANDLEDNING.md`, `CHANGELOG.md`, `docs/images/*` (ny tagning), `public/favicon.svg` vid behov; Test `tests/ui/rename.test.tsx`

- [ ] Tester: startskärmen visar `Maktspelet` och sloganen; `readTheme` läser `maktspelet-tema` när `maktspelet-tema` saknas och sparar i den nya; exportens filnamn börjar med `maktspelet-`. FAIL.
- [ ] Byt namn i kod och texter (inte format-id, IDB eller startkodsprefix). PASS; en sökning efter det gamla namnet utanför historik, format-id och IDB ger inget.
- [ ] README-länkar och bildadresser till `christerjohansson/maktspelet`; ta om skärmbilderna i README. Commit `feat: spelet heter nu Maktspelet`.

### Task 5: Windows-program

**Files:** Create `desktop/maktspelet.py`, `desktop/requirements.txt`, `desktop/maktspelet.spec`, `desktop/make_icon.py`, `desktop/tests/test_launcher.py`, `.github/workflows/windows.yml`; Modify `package.json` (script `desktop`), README, HANDBOK

- [ ] pytest: `resource()` hittar filer bredvid skriptet och i `_MEIPASS`; `storage_dir()` skapar `%APPDATA%/Maktspelet`; `port_free()` falsk när porten lyssnas; `fix_mimetypes()` ger `text/javascript` för `.js` även efter `mimetypes.add_type('text/plain','.js')`. FAIL.
- [ ] Implementera startaren (utkast /home/claude/desktop-draft); ikon genereras från favicon till `.ico`.
- [ ] Bygg lokalt på Linux med PyInstaller (`--onefile`) och kontrollera att binären innehåller `dist/index.html`.
- [ ] Arbetsflöde: på tagg `v*` och manuellt: Node 22 `npm ci && npm run build`, Python 3.12, pytest, PyInstaller, ladda upp `Maktspelet.exe` som artefakt och bifoga till releasen för taggen (`softprops/action-gh-release@v2`, `permissions: contents: write`). Commit `feat: Maktspelet som Windows-program`.

### Task 6: Dokumentation, granskning, release 0.10.0

- [ ] CHANGELOG 0.10.0, README (Windows-avsnitt, testantal), HANDBOK, LARARHANDLEDNING. Commit `docs: ...`.
- [ ] Hela sviten + tsc + pytest; Playwright-rök (start, rum, livevy).
- [ ] Färsk granskare (opus) över grenen; en rättningspass.
- [ ] Git flow lokalt till main med tagg `v0.10.0 – Maktspelet`, releasefiler i release/0.10.0. Ingen push.
