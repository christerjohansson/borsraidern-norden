# Etapp 5 – Kapitalmarknad, etik och ny tid (v0.5.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ny tid (1×/5×/20× börsdagar per minut med intradagskurser), startups och börsintroduktioner, nyemission, LBO, avknoppning, likvidation, konkurrensprövning, spelaren som VD, dolda reserver, karma och etiska dilemman, krypto och fysiska råvaror – släppt som v0.5.0.

**Architecture:** Motorn får nya moduler i `src/engine/capital/` (startups, ipo, emission, lbo, restructure, antitrust, ceo, ethics) och `src/engine/instruments/crypto.ts` samt `physical.ts`. Intradag sköts av `src/engine/intraday.ts` (Brownsk brygga mot förberäknad stängning) och workerns schema. Ny world-version 4 med migrering. UI: klocka, flik *Kapitalmarknad*, dilemmadialog och utökat styrelserum.

**Tech Stack:** TypeScript 7 strict, Preact 11, Vitest 5, Vite 8. Inga nya beroenden.

**Spec:** `docs/superpowers/specs/2026-12-24-borsraidern-design.md` §14 (och §5.6, §9).

## Global Constraints

- Git flow: `feature/kapitalmarknad` från `develop`; `release/0.5.0` → `main`, tagg `v0.5.0`, tillbaka till `develop`. Conventional Commits på svenska. Identitet Christer Johansson <christer.johansson@stenungsund.nu>.
- Deterministiskt: all slump via `Rng` eller egna härledda strömmar (`createRng(hash)`) som inte ändrar huvudströmmen i `stepDay`.
- Hastigheter: `Speed` 0 | 1 | 5 | 20 = börsdagar **per minut**. Intradag: 09:00–17:30 (510 min), uppdatering var 250 ms.
- Allt UI på svenska. Inga nätverksanrop, inga nya beroenden.
- Skandaler och olagligheter drabbar bara spelarens egna bolag och fiktiva startups – aldrig riktiga bolag som aktörer.
- Skatt: tjänst förenklat 32 % upp till 643 100 kr och 52 % över; krypto 30 % på vinst (AF); IPO-/emissionsvinster som vanliga kapitalvinster.
- Konkurrensprövning: sammanlagd omsättningsandel i bransch och land > 40 %, utredning 30 börsdagar; `config.antitrust` stänger av.
- LBO: förvärvslån ≤ 5 × målbolagets rörelseresultat.
- Riktad emission kräver ≥ 2/3 av rösterna.
- Lagringskostnad fysiska råvaror per år: olja 6 %, koppar 3 %, guld 0,5 %.
- Hela sviten (körs i två delar p.g.a. 180 s-gräns), `tsc` och `npm run build` gröna efter varje task.

## Review Focus

1. Paus, sparning eller *Nästa kvartal* mitt i en börsdag → priser landar i stängningskursen, inga dubbla dagar, inga NaN.
2. Order under dagen på ett bolag som går i konkurs eller avnoteras samma dag → nekas eller avräknas korrekt.
3. Nyemission/avknoppning i ett bolag där spelaren har optioner, blankning eller koncerninnehav → antal aktier, röster och positioner stämmer, inga pengar skapas.
4. LBO där tvångsinlösen misslyckas eller målbolaget går i konkurs → lånet ligger kvar hos köparen, marginalkrav fungerar.
5. Sparfil version 3 → migreras till 4 (karma 0, inga startups förlorade, dilemma-kö tom).

---

### Task 1: Tid och intradag

**Files:** Create `src/engine/intraday.ts`; Modify `src/worker/engine.worker.ts`, `src/worker/protocol.ts`, `src/ui/TimeControls.tsx`, `src/ui/App.tsx`; Test `tests/engine/intraday.test.ts`, `tests/worker/intraday-protocol.test.ts`.

**Interfaces:**
- `startDay(w: World): World` – kör `stepDay`, sparar `w.intraday = { from: Record<companyId, number>, to: Record<companyId, number>, f: 0 }` och sätter priserna till `from`.
- `advanceIntraday(w: World, df: number): World` – f += df (max 1); pris = brygga(from, to, f) med deterministiskt brus `hash(id, day, round(f·240))`, daglig volatilitet × 0,5; vid f = 1 exakt `to`.
- `finishDay(w: World): World` – f = 1, priser = `to`, `intraday` tas bort.
- `clockLabel(f: number): string` – `'09:00'` … `'17:30'`.
- Protocol: `ToWorker` `{ t: 'subtick'; dt: number /* ms */ }`; `EngineState.dayProgress`; `WorldView.clock: string`; `tick`/`skipQuarter`/`load` avslutar pågående dag först.
- Worker: timer 250 ms; `msPerDay = 60000 / speed`.

- [ ] **Step 1: Failing tests** – brygga: f=0 ger gårdagens stängning, f=1 ger dagens, alla mellanpriser > 0 och ändliga; två körningar med samma seed ger samma bana; `clockLabel(0)='09:00'`, `clockLabel(1)='17:30'`, `clockLabel(0.5)='13:15'`; protocol: 240 subticks à 250 ms vid speed 1 = exakt en ny börsdag; order under dagen genomförs till intradagskursen; `skipQuarter` mitt i dagen ger `day` +63 räknat från avslutad dag och inga dubbla dagar.
- [ ] **Step 2: Run** `npx vitest run tests/engine/intraday.test.ts tests/worker/intraday-protocol.test.ts` – Expected: FAIL.
- [ ] **Step 3: Implement.** TimeControls: titlar "1 börsdag per minut" osv.; klocka i tidningshuvudet.
- [ ] **Step 4: Run** testerna + svit + build – Expected: PASS.
- [ ] **Step 5: Commit** `feat(tid): en börsdag per minut med kurser som rör sig under dagen`

### Task 2: Datamodell version 4

**Files:** Create `src/engine/capital/types.ts`; Modify `src/engine/types.ts`, `src/engine/world.ts`, `src/save/migrate.ts`, `src/save/validate.ts`, `tests/engine/helpers.ts`; Test `tests/engine/capital-model.test.ts`.

**Interfaces:**
- `Startup { id; name; sector; country; stage: 'seed'|'A'|'B'|'C'|'redo'; valuationSEK; sharesOutstanding; investors: Record<ownerId, number /* aktier */>; foundedDay; status: 'aktiv'|'noterad'|'konkurs'; companyId?: string }`
- `IpoOffer { id; companyId; priceLocal; sharesOffered; openDay; closeDay; subscriptions: Record<accountId, number> }`
- `AntitrustCase { id; offerId; companyId; bidder; startDay; decisionDay; share: number }`
- `Dilemma { id; kind: string; title; text; companyId?: string; options: { id: string; label: string; legal: boolean }[]; createdDay }`
- `PlayerInfo.karma: number` (−100…100), `PlayerInfo.banUntilDay?: number`, `CompanyState.ceoIsPlayer?: string`, `CompanyState.hiddenReserves?: number`, `CompanyState.liquidated?: boolean`; `InstrumentKind` utökas med `'crypto'` (`CRY:BTC`, `CRY:ETH`) och `'physical'` (`PHY:OIL`, `PHY:GOLD`, `PHY:COPPER`).
- `World.version: … | 4`; `World.startups`, `World.ipos`, `World.antitrustCases`, `World.dilemmas` (öppna), `World.macro.crypto: { btc: number; eth: number }` (USD).

- [ ] **Step 1: Failing tests** – `createWorld` ger version 4, ~20 startups i blandade branscher och länder, karma 0, tomma `ipos`/`antitrustCases`/`dilemmas`, `macro.crypto` > 0; migrering 3 → 4 behåller konton och instrument; validering avvisar `startups` som inte är lista.
- [ ] **Step 2–5:** Run (FAIL) → implementera → svit grön → Commit `feat(engine): datamodell för kapitalmarknad och etik, sparfil version 4`

### Task 3: Startups och riskkapital

**Files:** Create `src/engine/capital/startups.ts`; Modify `src/engine/world.ts`, `src/engine/types.ts` (Action); Test `tests/engine/startups.test.ts`.

**Interfaces:** `stepStartups(w: World, rng: Rng): World` (kvartalsvis: framgång/stilla/konkurs, ny runda, nya startups årligen, `stage 'redo'` → `scheduleIpo`); Action `{ type: 'invest'; startupId: string; amountSEK: number }` (från AF, i pågående runda till rundans pris; minsta 100 000 kr); `startupValueSEK(w, ownerId): number` (ingår i nettoförmögenhet).

- [ ] **Step 1: Failing tests** – investering minskar kassan och ger aktier till rundans pris; konkurs skriver ned till noll och bokar förlust; framgång höjer värderingen; efter 6 simulerade år har minst en startup noterats (blir `CompanyState` på First North med spelarens aktier som position); nettoförmögenhet inkluderar startupandelar.
- [ ] **Step 2–5:** … Commit `feat(engine): startups och riskkapitalrundor`

### Task 4: Börsintroduktioner

**Files:** Create `src/engine/capital/ipo.ts`; Modify `src/engine/world.ts`, `src/engine/corporate.ts` (CorpOp `relist`); Test `tests/engine/ipo.test.ts`.

**Interfaces:** `scheduleIpo(w, companyId, sharesOffered): World` (teckningskurs 0,85 × verkligt värde, teckning 10 börsdagar); Action `{ type: 'subscribe'; ipoId: string; accountId: string; qty: number }` (kassa reserveras); `settleIpos(w, rng): World` (tilldelning pro rata vid överteckning, första dagens rörelse ±20 % efter stämning, bolaget blir `listed`); CorpOp `{ kind: 'relist'; share: number /* 0,1–0,5 */ }` för avnoterat kontrollerat bolag.

- [ ] **Step 1: Failing tests** – teckning reserverar och tilldelning återbetalar överskott; överteckning ger pro rata; relist av avnoterat helägt bolag säljer andelen till kassa och gör bolaget noterat; ISK kan teckna; inga pengar skapas (summa kassa + värde före/efter).
- [ ] **Step 2–5:** … Commit `feat(engine): börsintroduktioner och återintroduktion`

### Task 5: Nyemission

**Files:** Create `src/engine/capital/emission.ts`; Modify `src/engine/corporate.ts`, `src/engine/ai.ts`/`world.ts` (räddningsemission); Test `tests/engine/emission.test.ts`.

**Interfaces:** CorpOp `{ kind: 'rightsIssue'; amountLocal: number; discount: number /* 0,1–0,5 */ }` – nya aktier i varje aktieslag pro rata; varje ägare tecknar om kontot har kassa, annars säljs rätterna till teoretiskt värde; CorpOp `{ kind: 'directedIssue'; amountLocal: number; toAccountId: string }` – kräver ≥ 2/3 röster; `rescueIssue(c, w)` för AI-ägda/oägda bolag i kris (två kvartal negativt eget kapital).

- [ ] **Step 1: Failing tests** – företrädesemission: aktier och kassa ökar, ägarandel oförändrad för den som tecknar, spädning och kontant ersättning för den som inte kan; riktad nekas under 2/3; räddningsemission förhindrar konkurs; ingen pengaskapelse.
- [ ] **Step 2–5:** … Commit `feat(engine): företrädesemission, riktad emission och räddningsemission`

### Task 6: LBO

**Files:** Create `src/engine/capital/lbo.ts`; Modify `src/engine/types.ts` (Offer `lboLoanSEK?`), `src/engine/takeover.ts`, `src/engine/world.ts`; Test `tests/engine/lbo.test.ts`.

**Interfaces:** Offer-fält `financing?: 'kassa' | 'lbo'`; vid `lbo`: köparkontot lånar (≤ 5 × målbolagets EBIT i SEK) när budet registreras; efter fullföljd tvångsinlösen `pushDownDebt(w, offer)` flyttar lånet till målbolagets `debt` och kassa.

- [ ] **Step 1: Failing tests** – lån över 5 × EBIT nekas; fullföljt bud + inlösen flyttar skulden; misslyckat bud lämnar lånet hos köparen; konkurs i målbolaget efter push-down drabbar inte köparens konto.
- [ ] **Step 2–5:** … Commit `feat(engine): LBO med förvärvslån och skuldnedflyttning`

### Task 7: Avknoppning och likvidation

**Files:** Create `src/engine/capital/restructure.ts`; Modify `src/engine/corporate.ts`; Test `tests/engine/restructure.test.ts`.

**Interfaces:** CorpOp `{ kind: 'spinOff'; share: number; name: string }` – nytt `CompanyState` (id `<parent>-spin-<day>`) med andel av omsättning/EBIT/skuld, aktier delas ut pro rata (positioner skapas, blankare får motsvarande kort position); CorpOp `{ kind: 'liquidate' }` – tillgångar 0,85 × bokfört värde, skuld betalas, rest per aktie till ägare, `status 'bankrupt'` + `liquidated: true`.

- [ ] **Step 1: Failing tests** – avknoppning: summa värde för ägaren ungefär oförändrad, nytt bolag noterat, positioner pro rata; likvidation betalar ut rest och bolaget upphör; likvidation nekas utan kontroll.
- [ ] **Step 2–5:** … Commit `feat(engine): avknoppning och likvidation`

### Task 8: Konkurrensprövning

**Files:** Create `src/engine/capital/antitrust.ts`; Modify `src/engine/takeover.ts`/`world.ts`; Test `tests/engine/antitrust.test.ts`.

**Interfaces:** `marketShare(w, ownerId, sector, country): number` (omsättningsandel); vid fullföljt bud där andelen efter > 0,4 och `config.antitrust` → `AntitrustCase`, aktierna spärras (ingen kontroll) i 30 dagar; beslut: godkänt / villkor (avyttra 20 %) / förbud (köparen måste sälja ned under 30 % inom 63 dagar, annars tvångsförsäljning).

- [ ] **Step 1: Failing tests** – fall öppnas över 40 %; inga fall med `antitrust: false`; förbud leder till nedförsäljning; godkänt ger kontroll.
- [ ] **Step 2–5:** … Commit `feat(engine): konkurrensprövning av uppköp`

### Task 9: Spelaren som VD

**Files:** Create `src/engine/capital/ceo.ts`; Modify `src/engine/corporate.ts`, `src/engine/world.ts`; Test `tests/engine/ceo.test.ts`.

**Interfaces:** CorpOp `{ kind: 'appointSelf'; salarySEK: number; bonusPct: number; optionsPct: number }` – `ceoIsPlayer = owner`, personaloptioner som `OPT:`-position med 3 års löptid och lösen = kurs; årligen: lön och bonus (bonusPct × EBIT-ökning, max 3 × lön) till AF efter tjänsteskatt; skill ±0,1 efter resultat; nekas vid näringsförbud.

- [ ] **Step 1: Failing tests** – lön efter skatt (32/52 %) betalas vid årsskifte; bonus bara vid förbättring; optionerna finns och löses fysiskt vid förfall; näringsförbud nekar.
- [ ] **Step 2–5:** … Commit `feat(engine): spelaren som VD med lön, bonus och personaloptioner`

### Task 10: Dolda reserver, karma och etiska dilemman

**Files:** Create `src/engine/capital/ethics.ts`; Modify `src/engine/world.ts`, `src/engine/takeover.ts` (acceptans × karma), `src/engine/instruments/banks.ts` (kredit × karma); Test `tests/engine/ethics.test.ts`.

**Interfaces:** CorpOp `{ kind: 'hiddenReserves'; pct: number /* 0–0,05 av omsättningen */ }`; `rollDilemmas(w, side: Rng): World` (2–4 per år, mallar: insiderinfo, miljöutsläpp, fabriksnedläggning, mutor, vilseledande prospekt); Action `{ type: 'dilemma'; id: string; choice: string }`; `applyChoice` → karma ± och pengar; olagliga val ger `investigation` (sannolikhet ↑ vid låg karma) → böter (5–20 % av nettoförmögenhet), kursras i eget bolag, `banUntilDay` (2 år) vid grova brott; acceptans i bud × (1 + karma/400).

- [ ] **Step 1: Failing tests** – val påverkar karma; olagligt val + utredning ger böter och nyhet; näringsförbud hindrar styrelseåtgärder; dolda reserver jämnar ut rapporterat resultat och upptäckt ger kursfall; dilemman bara för spelaren.
- [ ] **Step 2–5:** … Commit `feat(engine): dolda reserver, karma och etiska dilemman`

### Task 11: Krypto och fysiska råvaror

**Files:** Create `src/engine/instruments/crypto.ts`, `src/engine/instruments/physical.ts`; Modify `src/engine/macro.ts` (krypto i egen slumpström), `src/engine/instruments/trading.ts` (prissättare `CRY`, `PHY`, terminer `FUT:BTC`/`FUT:ETH`); Test `tests/engine/crypto.test.ts`.

**Interfaces:** krypto: årsvolatilitet 70 %, krascher (−30–60 %) med låg sannolikhet; spot bara AF; fysiska råvaror bara `BOLAG` (icke bank/försäkring) och `HOLDING`; daglig lagringskostnad från kassa.

- [ ] **Step 1: Failing tests** – krypto nekas på ISK; köp/sälj bokar vinst; terminer på BTC finns; fysiskt lager nekas på AF och för banker; lagringskostnad dras; dagssteg ger inga NaN.
- [ ] **Step 2–5:** … Commit `feat(engine): krypto och fysiska råvarulager`

### Task 12: AI, nyheter och realism

**Files:** Modify `src/engine/ai.ts`, `src/engine/world.ts`, `tests/engine/sanity.test.ts`; Test `tests/engine/capital-ai.test.ts`.

- [ ] AI tecknar i IPO:er och investerar i startups (egen slumpström); nyheter: "X noteras på First North", "Nyemission i Y", "Konkurrensverket utreder…", "Ekobrottsmyndigheten granskar…". Realismtest 10 år: inga NaN, konkurser < 15 %, minst en IPO, index inom 0,4–6.
- [ ] Commit `feat(engine): AI och nyheter för kapitalmarknad`

### Task 13: Gränssnitt

**Files:** Create `src/ui/Kapitalmarknad.tsx`, `src/ui/DilemmaDialog.tsx`, `src/ui/CeoPanel.tsx`; Modify `src/ui/App.tsx`, `src/ui/Boardroom.tsx`, `src/ui/CompanyView.tsx` (LBO i budformuläret), `src/ui/Derivat.tsx` (krypto), `src/ui/Portfolio.tsx` (karma, startups), `src/worker/protocol.ts` (vy: startups, IPO:er, fall, dilemman, karma); Test `tests/ui/capital.test.tsx`.

- [ ] Tester: IPO-teckning skickar `subscribe`; investering skickar `invest`; dilemmadialogen pausar (speed 0) och skickar val; styrelserummet visar nyemission/avknoppning/likvidation/VD; klocka visas. Visuell kontroll med Playwright.
- [ ] Commit `feat(ui): kapitalmarknad, dilemman, VD-panel och klocka`

### Task 14: Dokumentation och release

**Files:** `src/data/glossary.ts` (≥ 194 begrepp), `docs/HANDBOK.md` (7 nya kapitel), `README.md`, `CHANGELOG.md` (0.5.0), `package.json` (0.5.0), `docs/images/*`; Test `tests/data/glossary.test.ts` (≥ 194).

- [ ] Commit `docs: handbok, ordlista och README för v0.5`

## Final

- Fristående granskning av hela grenen med Review Focus; Critical/Important rättas RED→GREEN; Minor loggas.
- Git flow till `main` med tagg `v0.5.0`; radera release-grenen och `.superpowers`.
