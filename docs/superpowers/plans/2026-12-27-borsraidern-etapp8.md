# Börsraidern v0.8–v0.9 "Klassrum, moddar och flerspelare" – implementationsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Del A (v0.8.0) ger moddar med egna bolag, startkod, resultatfil och lärarvy utan server. Del B (v0.9.0) ger flera mänskliga spelare i samma värld via en server i skolans nät, med lärarens livevy.

**Architecture:**
- **Del A:** lägger rena moduler (`mods`, `classroom`) runt den befintliga motorn. Loggen över åtgärder gör att ett spel kan spelas om och verifieras, eftersom motorn är deterministisk.
- **Del B:** generaliserar motorn från en människa (`HUMAN_ID`) till en aktörsparameter (världsversion 7). Servern får rum med nycklar, och ögonblicksbilderna byggs per spelare.

**Tech Stack:** Vite 8, TypeScript 7, Preact 11, Vitest 5 (jsdom), Node HTTP och SSE.

**Spec:** `docs/superpowers/specs/2026-12-27-borsraidern-etapp8-design.md`

## Global Constraints

- **Versioner:** Del A behåller världsversion 6, och alla nya fält är valfria. Del B inför världsversion 7 med `toV7`.
- **Moddfil:** högst 1 MB och 200 bolag. Varje id börjar med `mod-`. Bolagen får `fictional: true` och `dataQuality: 'fiktiv'`.
- **Startkod:** formen `BR8-XXXX-XXXX-XXXX`, Crockford base32 med kontrollsiffra. Längden är 1–10 år.
- **Server:**
  - Den är lokal som standard. Nätläget kräver `--natverk`.
  - Rumskoden har 6 tecken. Nycklarna är 128 bitar från `crypto.randomBytes`.
  - Spärrar per spelare: 20 meddelanden per sekund och 64 kB per meddelande. Högst 40 spelare.
- **Flerspelare:** ett dilemma har tidsfristen 5 börsdagar, och därefter väljs alternativ 0. Varje klient får högst en ögonblicksbild per sekund.
- **Git:** Conventional Commits på svenska. Git flow: `feature/klassrum-och-moddar`, därefter `release/0.8.0`. `feature/flerspelare`, därefter `release/0.9.0`.
- **Tester:** de körs i två delar, `tests/engine tests/save tests/worker` och `tests/ui tests/media tests/data`. Servertester ligger i `tests/worker`.

## Review Focus

1. **En modd med fientliga värden.** Det gäller värden som NaN, negativa aktier, 10⁹ bolag, HTML i namnet eller id-krockar med riktiga bolag. Modden ska nekas med ett tydligt fel och får aldrig krascha motorn. *Test i Task 1.*
2. **Ett manipulerat resultat.** Eleven ändrar förmögenheten, tar bort en dålig affär ur loggen eller byter kod. Filen ska få statusen *avviker* eller *fel kod*. *Test i Task 4.*
3. **Omspelning med åtgärder mitt i en börsdag, dilemman och `continue`.** Omspelningen ska ge exakt samma slutvärld. *Test i Task 3.*
4. **Två människor i samma värld.** Den ena spelarens affär, tips, tillsyn eller dilemma får inte påverka den andras konto, mätare eller vy. *Test i Task 7.*
5. **Nätläget.**
   - Åtgärder utan nyckel, med en annan spelares konto eller från en främmande Host ska nekas.
   - Bara värden får styra tiden.
   - En spelare som skickar för mycket ska stoppas.

   *Test i Task 9.*

---

## Del A – v0.8.0 "Klassrum och moddar"

### Task 1: Moddformat och validering

**Files:**
- Create: `src/mods/schema.ts`, `docs/moddar/exempel-modd.json`
- Test: `tests/data/mods.test.ts`

**Interfaces:**
- `interface ModFile { format: 'borsraidern-modd'; version: 1; name: string; author?: string; description?: string; companies: CompanySeed[] }`
- `validateMod(x: unknown): { mod: ModFile; warnings: string[] } | { errors: string[] }`. Kontrollerar:
  - typer och uppräkningar (land, valuta, lista, bransch)
  - att valutan hör till landet
  - intervall för siffrorna
  - unika id med prefixet `mod-` och ingen krock med `ALL_COMPANIES`
  - högst 200 bolag
  - att namnen är högst 60 tecken och har en ticker på högst 10 tecken

  Bolagen får `fictional: true` och `dataQuality: 'fiktiv'`.
- `modHash(mod: ModFile): string`: FNV-1a över kanonisk JSON, 8 tecken base32.
- `MAX_MOD_BYTES = 1_048_576`

- [ ] **Step 1: Skriv testerna.**
  - `exempelmodden är giltig`
  - `NaN, negativt börsvärde, fel valuta för landet och okänd bransch nekas med felrad per bolag`
  - `id-krock med riktigt bolag och dubbla id nekas`
  - `201 bolag nekas`
  - `HTML i namnet sparas som text`: valideringen godtar texten och UI-testet i Task 2 visar att den inte tolkas.
  - `modHash är stabil oberoende av nyckelordning`
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera `schema.ts` och exempelmodden med fem bolag i olika länder.
- [ ] **Step 4:** Kör `npx vitest run tests/data`. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: moddformat för egna bolag med validering`.

### Task 2: Importera modd vid Nytt spel

**Files:**
- Modify: `src/engine/types.ts` (`GameConfig.mod?: { name: string; hash: string; only: boolean }`), `src/engine/world.ts`, `src/worker/protocol.ts`, `src/ui/NewGame.tsx`
- Test: `tests/engine/mods-world.test.ts`, `tests/ui/mods.test.tsx`

**Interfaces:**
- `createWorld(cfg, seeds)`: oförändrad signatur. Klienten skickar `{ t: 'new'; cfg; mod?: ModFile }`, och protokollet validerar modden igen. Bolagen läggs till eller, med `only`, ersätter de riktiga. Det moddade id:t sparas i `cfg.mod`.
- Moddens bolag finns i världens `companies`, så sparfilen bär modden utan extra fält.
- `NewGame`:
  - filväljaren *Importera modd*, som läser filen med `File.text()` och kontrollerar storleken före tolkning
  - förhandsgranskning med namn, antal bolag, fel och varningar
  - kryssrutan *Bara moddens bolag*

- [ ] **Step 1: Skriv testerna.**
  - `ny värld med modd har moddens bolag märkta fiktiva`
  - `only ger bara moddens bolag och index räknas`
  - `protokollet nekar en ogiltig modd även om klienten skickar den`
  - `NewGame visar förhandsgranskning och fel` (jsdom med en `File`-attrapp)
  - `bolagsnamn med <b> visas som text`
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör `npx vitest run tests/engine tests/worker tests/ui`. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: importera modd med egna bolag vid nytt spel`.

### Task 3: Logg och omspelning

**Files:**
- Create: `src/classroom/replay.ts`
- Modify: `src/engine/types.ts` (`World.log?: LogEntry[]`, `GameConfig.classroom?: { code: string; years: number }`), `src/worker/protocol.ts`
- Test: `tests/engine/replay.test.ts`

**Interfaces:**
- `interface LogEntry { day: number; f: number; a: Action | { type: 'continue' } }`
- I klassrumsspel (när `cfg.classroom` är satt) lägger protokollet till varje lyckad åtgärd i `w.log` med `f = w.intraday?.f ?? 1`. Det gäller också `continue`.
- `replay(cfg: GameConfig, seeds: CompanySeed[], log: LogEntry[], toDay: number): World`. Funktionen:
  - skapar världen
  - kör `startDay` och `advanceIntraday` för varje dag fram till varje loggpost, och lägger åtgärden på exakt rätt `f`
  - avslutar med `finishDay` till `toDay`
- `worldHash(w: World): string`: FNV-1a över dag, priser, konton och spelare, avrundade till öre.

- [ ] **Step 1: Skriv testerna.**
  - `spel med köp, blankning, optioner, dilemmaval och continue mitt på dagen spelas om till samma worldHash` (Review Focus 3)
  - `logg utanför klassrumsspel saknas`
  - `en åtgärd med fel nekas och loggas inte`
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS. Om omspelningen avviker: felsök med superpowers:systematic-debugging (källor till icke-determinism). Testet får inte göras svagare.
- [ ] **Step 5:** Commit: `feat: logg och deterministisk omspelning av klassrumsspel`.

### Task 4: Startkod, resultatfil och verifiering

**Files:**
- Create: `src/classroom/code.ts`, `src/classroom/result.ts`
- Test: `tests/engine/classroom.test.ts`

**Interfaces:**
- `encodeCode(p: { seed: number; capital: 1e7 | 1e8 | 1e9; ai: 0–4; aiDifficulty; playerDifficulty; years: 1–10; modHash?: string }): string`
- `decodeCode(code: string): CodeParams | { error: string }`. Funktionen tolererar gemener och bindestreck och kontrollerar kontrollsiffran.
- `interface ResultFile { format: 'borsraidern-resultat'; version: 1; app: string; code: string; player: string; finalDay: number; claimed: { wealthSEK: number; hash: string }; log: LogEntry[]; mod?: ModFile }`
- `buildResult(w: World, modFile?: ModFile): ResultFile`
- `verifyResult(r: ResultFile, expectedCode?: string): { status: 'verifierad' | 'avviker' | 'fel kod' | 'ogiltig'; wealthSEK: number; vsIndex: number; karma: number; maxHeatStage: number; trades: number; reason?: string }`. Funktionen spelar om loggen med `replay` och jämför förmögenhet och kontrollsumma.

- [ ] **Step 1: Skriv testerna.**
  - `koda och avkoda ger samma värden`
  - `en ändrad bokstav ger fel kontrollsiffra`
  - `ärligt resultat blir verifierat`
  - `ändrad förmögenhet blir avviker`
  - `borttagen loggpost blir avviker`
  - `annan kod blir fel kod`
  - `modd med fel kontrollsumma blir ogiltig`
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: startkod, resultatfil och verifiering genom omspelning`.

### Task 5: Klassrumsspel och lärarvy i gränssnittet

**Files:**
- Create: `src/ui/Teacher.tsx`
- Modify: `src/ui/NewGame.tsx` (fliken *Gå med med startkod*), `src/ui/App.tsx`, `src/ui/modern/Shell.tsx` (klassrumsraden och *Ladda ner resultat*), `src/worker/protocol.ts` (`{ t: 'verify'; files: ResultFile[] }`, som verifierar i workern en fil i taget och skickar framsteg)
- Test: `tests/ui/classroom.test.tsx`, `tests/worker/classroom-protocol.test.ts`

**Interfaces:**
- **Lärarvyn:**
  - Formuläret *Skapa startkod* visar koden och knappen *Kopiera*.
  - *Läs in resultatfiler* tar flera filer.
  - Topplistan har kolumnerna Namn, Förmögenhet, Mot index, Karma, Tillsyn, Affärer och Status.
  - *Exportera CSV* använder semikolon, UTF-8 med BOM och decimalkomma.
- **Klassrumsspel:**
  - När `day >= years × 252` visas slutdialogen med *Ladda ner resultat*.
  - Spelet fortsätter inte efter slutet.
  - Laddning är tillåten bara för sparfiler med samma kod.

- [ ] **Step 1: Skriv testerna.**
  - `gå med med giltig kod startar klassrumsspel med rätt inställningar`
  - `ogiltig kod ger felmeddelande`
  - `slutdialogen visas vid sista dagen`
  - `lärarvyn läser in två filer och visar verifierad och avviker`
  - `CSV har rubrikrad och decimalkomma`
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör UI-delen, `tsc` och `build`. Väntat utfall: PASS.
- [ ] **Step 5:** Kontrollera visuellt med Playwright i bredderna 1440 och 390 och i båda temana.
- [ ] **Step 6:** Commit: `feat: klassrumsspel och lärarvy`.

### Task 6: Dokumentation och release v0.8.0

- [ ] Skriv `docs/LARARHANDLEDNING.md`. Den ska innehålla:
  - tre lektionsupplägg: 60 minuter för gymnasiet, 3 × 60 minuter, och ett seminarium för högskolan med krisreflektioner
  - diskussionsfrågor
  - bedömningsstöd
  - hur man gör med startkod och resultatfil
- [ ] Skriv `docs/MODDAR.md` med fält, gränser, exempel och felsökning.
- [ ] Uppdatera README (funktioner, skärmdumpar på lärarvyn och moddimport, testantal och färdplan), HANDBOK (kapitel 34–35) och CHANGELOG (0.8.0).
- [ ] Kör hela sviten, `tsc` och `build`, och låt en fristående granskare gå igenom grenen. Rätta Critical och Important med tester.
- [ ] Release `v0.8.0 – Klassrum och moddar` med git flow. Ingen push.

---

## Del B – v0.9.0 "Flerspelare och live-klassrum"

### Task 7: Världsversion 7 med flera människor

**Files:**
- Modify:
  - `src/engine/types.ts`. `PlayerInfo` får fältet `learning?: { trades; history; reflections; concepts; achievements; challenges; watchlist; alerts; tips; rumours; lawsuits; shortReports }`. Fälten flyttas från `World` till varje människa.
  - Alla moduler som använder `HUMAN_ID` eller `HUMAN = 'p'` (omkring 100 ställen i `world`, `learning`, `contacts`, `supervision`, `dirty`, `chains`, `ethics`, `watch` och `worker/*`).
  - `src/save/migrate.ts` (`toV7`)
- Test: `tests/engine/multiplayer.test.ts`, plus befintliga tester uppdaterade till version 7

**Interfaces:**
- `createWorld(cfg, seeds, humans?: { id: string; name: string; color: string }[])`. Standardvärdet är en människa med id `'p'`, så enspelarläget är oförändrat.
- Varje människa får kontona `${id}-af`, `${id}-isk` och `${id}-kf`.
- `isHuman(w, id)` och `humans(w)` ersätter jämförelser med `HUMAN_ID`.
- Alla actions får `actor?: string`. Standardvärdet är `'p'`. Servern sätter det, och klienten kan aldrig välja det själv.
- Dilemma får `owner` och `deadline`. `stepDay` väljer alternativ 0 när tidsfristen gått ut, och bara i flerspelare (`humans(w).length > 1`).
- `toV7` flyttar världens fält till spelare `'p'`.

- [ ] **Step 1: Skriv testerna.**
  - `två människor har egna konton och egen tillsynsmätare`
  - `ett tips eller ett rykte för A påverkar inte B`
  - `dilemma för A pausar inte och väljs automatiskt efter fem dagar`
  - `en v6-sparfil migreras till v7 och enspelarspelet är oförändrat` (samma `worldHash` efter 100 dagar som före refaktoreringen; referensvärdet tas fram i Step 2)
- [ ] **Step 2:** Ta fram referenskontrollsumman på `develop` innan något ändras. Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Refaktorera modul för modul och kör hela sviten efter varje modul.
- [ ] **Step 4:** Kör hela sviten. Väntat utfall: PASS.
- [ ] **Step 5:** Commit per modul: `refactor: <modul> hanterar flera mänskliga spelare`. Därefter commit: `feat: världsversion 7 med flera människor`.

### Task 8: Vyer per spelare

**Files:**
- Modify: `src/worker/protocol.ts`, `learningView.ts`, `instrumentsView.ts`, `capitalView.ts`, `ratesView.ts`
- Test: `tests/worker/multiplayer-view.test.ts`

**Interfaces:**
- `buildView(w, speed, chainFor, viewer = 'p')`. Allt som heter *mitt* och *mina* räknas för `viewer`.
- `WorldView` får `me: string`, `isHost: boolean` och `players[].online?`.

- [ ] **Step 1: Skriv testet** `vyn för A visar A:s konton, tips och dilemman men inte B:s`.
- [ ] **Step 2–4:** Kör testet (FAIL), implementera och kör igen (PASS).
- [ ] **Step 5:** Commit: `feat: ögonblicksbilder per spelare`.

### Task 9: Spelrum, nycklar och nätläge på servern

**Files:**
- Create: `src/server/room.ts`
- Modify: `src/server/http.ts`, `server/main.ts` (flaggorna `--natverk` och `--port`), `package.json` (skriptet `klassrum`)
- Test: `tests/worker/room.test.ts`, `tests/worker/server-lan.test.ts`

**Interfaces:**
- `class Room`. Rummet har:
  - `code` (6 tecken utan förväxlingsbara tecken) och `hostKey`
  - `join(code, name)`, som returnerar `{ playerId, key }` eller fel
  - `kick(id)`
  - `handle(key, msg)`, som sätter `actor` från nyckeln och nekar `new`, `load`, `speed`, `skipQuarter` och `tick` för andra än värden
  - spärrar per nyckel
- HTTP-vägar:
  - `POST /join`
  - `POST /msg` med headern `X-Nyckel`
  - `GET /events?nyckel=`, med SSE per klient och ögonblicksbilder byggda för spelaren högst en gång per sekund
  - `GET /` och `/assets/*`, som levererar `dist/` statiskt med rätt MIME-typer
  - `GET /larare?nyckel=`
- Nätläge:
  - Servern lyssnar på `0.0.0.0`.
  - Tillåtna Host-namn är `os.networkInterfaces()` plus localhost.
  - Origin ska vara samma som Host.
  - Länken och rumskoden skrivs ut i terminalen.

- [ ] **Step 1: Skriv testerna** (Review Focus 5):
  - `utan nyckel 401`
  - `annan spelares konto nekas`
  - `främmande Host 403`
  - `bara värden ändrar hastighet`
  - `21 meddelanden på en sekund ger 429`
  - `40 spelare, den 41:a nekas`
  - `statiska filer levereras och sökvägar med .. nekas`
- [ ] **Step 2–4:** Kör testerna (FAIL), implementera och kör igen (PASS).
- [ ] **Step 5:** Commit: `feat: spelrum med nycklar och nätläge för servern`.

### Task 10: Anslutning och flerspelare i gränssnittet

**Files:**
- Create: `src/ui/Join.tsx`
- Modify: `src/worker/client.ts` (serverTransport med nyckel), `src/ui/App.tsx`, `Shell.tsx`, `DilemmaDialog.tsx` (nedräkning)
- Test: `tests/ui/multiplayer.test.tsx`

**Interfaces:**
- Anslutningsskärmen har fälten Rumskod och Namn och knappen *Anslut*. Adressen är förifylld när sidan levereras av servern.
- Tidskontrollerna är inaktiva med förklaringen "Värden styr tiden" när `!isHost`.
- Spelarlistan visar färg och om spelaren är ansluten.

- [ ] **Step 1: Skriv testerna.**
  - `anslutning med rumskod skickar join och sparar nyckeln i minnet`
  - `tidskontrollerna är låsta för icke-värd`
  - `dilemmat visar dagar kvar`
- [ ] **Step 2–4:** Kör testerna (FAIL), implementera och kör igen (PASS).
- [ ] **Step 5:** Kör ett test från början till slut med två webbläsarflikar mot `npm run klassrum` i Playwright: två spelare handlar och värden pausar.
- [ ] **Step 6:** Commit: `feat: anslut till spelrum och spela flera samtidigt`.

### Task 11: Lärarens livevy

**Files:**
- Create: `src/ui/TeacherLive.tsx`
- Modify: `src/server/http.ts` (lärarvägen), `src/worker/protocol.ts` (`leaderboard(w)`)
- Test: `tests/ui/teacher-live.test.tsx`, `tests/worker/leaderboard.test.ts`

**Interfaces:**
- `leaderboard(w): { id; name; wealthSEK; vsIndex; karma; heatStage; trades; online }[]`
- Livevyn har topplistan, hastighet och paus, *Ta bort spelare* och *Exportera CSV*. Den använder samma CSV-funktion som i Task 5.

- [ ] **Step 1: Skriv testerna.**
  - `topplistan sorteras på förmögenhet`
  - `ta bort spelare stänger dess anslutning`
  - `CSV som i Task 5`
- [ ] **Step 2–4:** Kör testerna (FAIL), implementera och kör igen (PASS).
- [ ] **Step 5:** Commit: `feat: lärarens livevy för spelrum`.

### Task 12: Dokumentation, säkerhetsgranskning och release v0.9.0

- [ ] Uppdatera `docs/LARARHANDLEDNING.md` med ett avsnitt om live-klassrum: starta, nätverk, brandvägg, rumskod och vad man gör om eleverna inte når servern.
- [ ] Uppdatera README, HANDBOK (kapitel 36) och CHANGELOG (0.9.0).
- [ ] Låt en fristående granskare gå igenom grenen med fokus på säkerheten i nätläget: nycklar, Host och Origin, statiska sökvägar, spärrar och att klienten inte kan välja aktör. Rätta Critical och Important med tester.
- [ ] Release `v0.9.0 – Flerspelare och live-klassrum` med git flow. Ingen push.
