# Etapp 6 – Historia och tillsyn (v0.6.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Påhittade bolag, sju historiska händelsekedjor i fritt spel, tillsynsmätare, kontakter med tips, reflektion, beteendefinans, begrepp när de behövs, KF, bevakningslista och larm, svårighetsgrad, prestationer, utmaningar, bildtabell och en lokal server – släppt som v0.6.0.

**Architecture:** Nya motormoduler `src/engine/chains.ts`, `supervision.ts`, `contacts.ts`, `learning.ts`, `watch.ts`; data i `src/data/chains.json`, `src/data/contacts.ts`, `src/data/companies/fiktiva.json`. World version 5. Workern exponerar nya vyer och åtgärder. UI: flikarna *Tillsyn* och *Lärande*, reflektions- och begreppsdialoger. Server i `server/main.ts` (HTTP + SSE) byggd med Vite SSR.

**Tech Stack:** TypeScript 7 strict, Preact 11, Vitest 5, Vite 8, Node (server). Inga nya beroenden.

**Spec:** `docs/superpowers/specs/2026-12-25-borsraidern-etapp6-design.md`

## Global Constraints

- Git flow: `feature/historia-och-tillsyn` från `develop`; `release/0.6.0` → `main`, tagg `v0.6.0`, tillbaka till `develop`. Conventional Commits på svenska. Identitet Christer Johansson <christer.johansson@stenungsund.nu>. Ingen push.
- Deterministiskt: all ny slump via egna strömmar `createRng((w.day * K + hashStr(x)) >>> 0)`; huvudströmmen i `stepDay` ändras inte. Befintliga tester får inte ändra utfall.
- Skandaler i kedjorna drabbar bara påhittade bolag (`fictional: true`) och makro/bransch; aldrig ett riktigt bolag som aktör.
- Tillsyn: steg 30/55/80; minskning 0,2 per dag; utredning 42 börsdagar; handelsförbud 63 börsdagar; stängd period 21 börsdagar före kvartalsskiftet. Svårighetsfaktor lätt 0,6 / normal 1 / svår 1,4 på ökningar.
- ISK och KF delar skattefri nivå 300 000 kr.
- Allt UI på svenska. Hela sviten (två delar), `tsc` och `npm run build` gröna efter varje task.

## Review Focus

1. Sparfil från v0.5 laddas → migreras till v5 utan NaN, och spelet går vidare.
2. Kedja som startar när det påhittade bolaget redan är avnoterat, uppköpt eller i konkurs → hoppar över bolagseffekter utan krasch.
3. Handelsförbud under pågående bud eller budplikt → bud och tvångsförsäljning fungerar, bara nya order nekas.
4. Tips om ett bolag som avnoteras innan horisonten → tipset förfaller tyst.
5. Server: två snabba meddelanden efter varandra → handläggs i ordning, SSE-strömmen får alla snapshots.

---

### Task 1: World v5, typer, migrering och KF

**Files:** Modify `src/engine/types.ts`, `src/engine/world.ts`, `src/engine/accounts.ts`, `src/engine/ownership.ts`, `src/data/rules.ts`, `src/save/migrate.ts`, `src/save/validate.ts`. Test `tests/engine/etapp6-world.test.ts`.

**Interfaces – Produces:**
- `World.version: 1|2|3|4|5`; nya fält enligt spec; `PlayerInfo.heat?: number; heatStage?: 0|1|2|3; investigationUntil?: number; tradingBanUntil?: number`.
- `GameConfig.playerDifficulty?: 'lätt'|'normal'|'svår'`; `AccountType` + `'KF'`; `NewsItem.image?: string; chainId?: string`.
- `createWorld` skapar `p-kf` (0 kr) och tomma v5-fält; `migrateWorld` v4→v5.
- `holdingsFromAccounts`: KF-innehav får ägaren `'kf-forsakring'`.
- `yearEndTax`: ISK+KF delar 300 000 kr (fördelas proportionellt mot underlaget).

- [ ] Test: `createWorld` ger version 5, KF-konto, tomma listor; `migrateWorld(v4)` ger v5 med samma fält; KF-blankning nekas; KF-innehav ger inga röster; ISK 200 000 + KF 200 000 → skatt på 100 000.
- [ ] Implementera, kör, commit `feat(engine): world v5, kapitalförsäkring och nya fält`.

### Task 2: Påhittade bolag

**Files:** Create `src/data/companies/fiktiva.json`; modify `src/data/companies/index.ts`, `src/data/loadCompanies.ts`, `types.ts` (`CompanySeed.fictional?: boolean`). Test `tests/data/fiktiva.test.ts`.

- [ ] Test: exakt åtta bolag med `fictional: true`, unika id (`fx-*`), giltiga sektorer, finns i `ALL_COMPANIES`; Polstjärnan på First North.
- [ ] Implementera, commit `feat(data): åtta påhittade bolag`.

### Task 3: Händelsekedjor

**Files:** Create `src/engine/chains.ts`, `src/data/chains.json`; modify `world.ts`. Test `tests/engine/chains.test.ts`.

**Interfaces – Produces:**
- `ChainDef { id; title; era; probPerYear; minDay; companies: string[]; steps: ChainStep[]; questions: string[]; lesson: string }`, `ChainStep { offset; title; body; tone; image?; frontpage?; effect: { gdp?; rate?; sentiment?; sectorDemand?: Partial<Record<SectorId, number>>; companies?: Record<string, { price?: number; drift?: number; revenue?: number; debt?: number; stateTakeover?: boolean }> }; dilemma?: 'publicera' }`.
- `ChainState { id; startDay; step; done: boolean; indexStart: number; worthStart: number }`.
- `stepChains(w: World): World` (anropas i `stepDay` efter `rollDilemmas`); `startChain(w, id): World` (för tester).

- [ ] Test: `startChain` + 400 dagar → alla steg körda, nyheter med `chainId` och `image`, påhittat bolags kurs påverkad; bara en aktiv kedja; samma kedja startar inte två gånger; avnoterat bolag hoppas över; deterministiskt (två körningar lika); 30 års spel ger 3–20 kedjor.
- [ ] Implementera (dilemmat `publicera` läggs i `ethics.ts`), commit `feat(engine): historiska händelsekedjor`.

### Task 4: Tillsynsmätare

**Files:** Create `src/engine/supervision.ts`; modify `world.ts`, `ethics.ts`, `accounts`-ordervägen i `applyAction`. Test `tests/engine/supervision.test.ts`.

**Interfaces – Produces:** `addHeat(w, owner, amount, reason): World`; `stepSupervision(w): World`; `tradingBanned(w, owner): boolean`; `CLOSED_PERIOD = 21`.

- [ ] Test: 30 → brev (nyhet), 55 → utredning och efter 42 dagar avgift, 80 → handelsförbud som nekar order men inte bud; minskning 0,2/dag; svår skalar 1,4; insiderdilemmat `kop` ger +30; handel i eget bolag inom 21 dagar före kvartalsskiftet ger +8.
- [ ] Implementera, commit `feat(engine): tillsynsmätare och Finansinspektionen`.

### Task 5: Kontakter och tips

**Files:** Create `src/data/contacts.ts`, `src/engine/contacts.ts`; modify `world.ts`. Test `tests/engine/contacts.test.ts`.

**Interfaces – Produces:** `CONTACTS: Contact[]` (7); `Tip { id; contactId; companyId; dir: 1|-1; createdDay; horizon; insider; true: boolean; resolved: boolean }`; `stepTips(w): World`; `onHumanTrade(w, companyId, qty): World`.

- [ ] Test: tips uppstår (≈ 12 per år); sant tips flyttar kursen i riktningen vid horisonten; falskt gör inget; insidertips + köp i riktningen → heat +30 och karma −10; tips på avnoterat bolag förfaller.
- [ ] Implementera, commit `feat(engine): kontakter och tips`.

### Task 6: Lärande – affärslogg, beteende, reflektion, begrepp

**Files:** Create `src/engine/learning.ts`; modify `world.ts`, `chains.ts`. Test `tests/engine/learning.test.ts`.

**Interfaces – Produces:** `logTrade(w, companyId, qty, price): World`; `behaviour(w): { pgr: number; plr: number; chase: number; turnover: number; trades: number }`; `returnsVsIndex(w, days): { me: number; index: number }`; `Reflection { id; chainId; title; startDay; endDay; me; index; trades; questions; lesson; answers?: string[] }`; `seeConcept(w, id): World`; concepts: `budplikt`, `flaggning`, `marginalkrav`, `blankning`, `stangd-period`, `insider`, `isk-kf`.

- [ ] Test: logg skapas av order; PGR/PLR räknas rätt på konstruerade affärer; köp efter +10 % på 20 dagar räknas som flock; kedjeslut skapar reflektion med index- och egen avkastning; `reflect`-åtgärd sparar svar; `seeConcept` lägger till en gång.
- [ ] Implementera, commit `feat(engine): lärande, reflektion och begrepp`.

### Task 7: Prestationer, utmaningar, svårighetsgrad

**Files:** modify `learning.ts`, `world.ts`. Test `tests/engine/achievements.test.ts`.

**Interfaces – Produces:** `ACHIEVEMENTS` (12); `checkAchievements(w): World`; `CHALLENGES` (3); `startChallenge(w, id): World`; `stepChallenges(w): World`.

- [ ] Test: första affären låses upp med nyhet; utmaning *pressa blankaren* lyckas vid +40 % inom 63 dagar och misslyckas annars; *First North* lyckas när spelarens startup noteras.
- [ ] Implementera, commit `feat(engine): prestationer och utmaningar`.

### Task 8: Bevakningslista och larm

**Files:** Create `src/engine/watch.ts`. Test `tests/engine/watch.test.ts`.

**Interfaces – Produces:** åtgärder `watch {companyId, on}`, `alert {companyId, kind: 'över'|'under', price}`, `removeAlert {id}`; `checkAlerts(w, prices): World` (anropas vid dagsslut och intradag).

- [ ] Test: larm utlöses en gång och tas bort; bevakning växlar.
- [ ] Implementera, commit `feat(engine): bevakningslista och kurslarm`.

### Task 9: Workerns vyer och åtgärder

**Files:** modify `src/worker/protocol.ts`; create `src/worker/learningView.ts`. Test `tests/worker/etapp6-protocol.test.ts`.

- [ ] `WorldView.learning`, `supervision`, `contacts`, `watch`; `CompanyRow.fictional`, `watched`, `leverage` (nettoskuld/EBIT). Åtgärderna `reflect`, `ackConcept`, `watch`, `alert`, `removeAlert`, `startChallenge` ägs alltid av människan.
- [ ] Test: vyn innehåller fälten; åtgärderna når motorn; intradagslarm. Commit `feat(worker): vyer för tillsyn och lärande`.

### Task 10: Gränssnitt

**Files:** Create `src/ui/Tillsyn.tsx`, `src/ui/Larande.tsx`, `src/ui/ReflectionDialog.tsx`, `src/ui/ConceptCard.tsx`; modify `App.tsx`, `Market.tsx`, `CompanyView.tsx`, `NewGame.tsx`, `Portfolio.tsx`, `styles.css`. Test `tests/ui/etapp6.test.tsx`.

- [ ] Flikar *Tillsyn* och *Lärande*; tillsynsmätare i huvudet; reflektions- och begreppsdialog; filter och stjärna i Marknad; märkning "påhittat bolag"; bevaka/larm i bolagsvyn; svårighetsgrad i Nytt spel; KF i portföljen.
- [ ] Test: flikarna renderar; dialogerna skickar rätt åtgärd; filtret *påhittade bolag* visar åtta. Commit `feat(ui): tillsyn, lärande, bevakning och KF`.

### Task 11: Bilder och Börspostens specialutgåva

**Files:** modify `src/media/illustrations.ts`, `src/media/frontpage.ts`, `src/ui/art/Art.tsx`, `src/ui/Newspaper.tsx`, `src/data/events.json` (fältet `image`). Test `tests/media/etapp6-media.test.ts`.

- [ ] Alla id:n ur `docs/bildprompter.md` i tabellen med `src: img/<id>.jpg` och `fallback`; `ArtImage` byter till SVG vid laddfel; `news.image` vinner; kedjans förstasida ger specialutgåva.
- [ ] Test: varje händelse och kedjesteg har ett bild-id som finns i tabellen; specialutgåvan visas. Commit `feat(media): bildtabell och specialutgåva`.

### Task 12: Lokal server

**Files:** Create `server/main.ts`, `server/engineHost.ts`, `src/worker/transport.ts`; modify `src/worker/client.ts`, `src/worker/engine.worker.ts`, `package.json` (`server`), `vite.config.ts` vid behov. Test `tests/worker/server.test.ts`.

- [ ] `EngineHost` (delad schemaläggning för worker och server); `POST /msg`, `GET /events` (SSE), CORS för localhost; klienten väljer transport via `?server=`.
- [ ] Test: host på slumpport, `new` → snapshot över SSE, två meddelanden i ordning. Commit `feat(server): lokal server för motorn`.

### Task 13: Dokumentation och release

- [ ] README (funktioner, tester, server), HANDBOK (tillsyn, kontakter, lärande, KF, kedjor), CHANGELOG 0.6.0, version 0.6.0, skärmbilder.
- [ ] Granskning av hela grenen med fristående granskare; åtgärda kritiska och viktiga fynd.
- [ ] `release/0.6.0` → `main` med tagg `v0.6.0`, tillbaka till `develop`.
