# Börsraidern v0.7 "Fastigheter och räntor" – implementationsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ge spelet räntor som spelaren kan läsa av och agera på. Det omfattar:
- Riksbanken och övriga centralbanker
- fastighetsbolag med fastighetsbok
- bostadspriser
- swappar
- konvertering av konvertibler
- optionsstrategier
- smutsiga knep
- rapportdagar
- sammanläggning av aktier

**Architecture:** Varje område är en egen motormodul med rena funktioner, `(World) => World` eller `(CompanyState, MacroState) => …`. Modulerna anropas från `stepDay` och `applyAction` i `src/engine/world.ts`. Världsversion 6 får valfria fält och migreras från version 5. Worker-vyerna i `protocol.ts` och `instrumentsView.ts` exponerar data till de delade UI-komponenterna, som används av båda temana.

**Tech Stack:** Vite 8, TypeScript 7, Preact 11, Vitest 5 (jsdom för UI-tester), fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-27-borsraidern-etapp7-design.md`

## Global Constraints

- Världsversion 6. `migrate.ts` har `toV6` och `validate.ts` accepterar version 6.
- Nya slumpinslag använder egna strömmar: `createRng((day*K + hash)>>>0)`. Huvudströmmen i `stepDay` får inte få fler eller färre anrop.
- Räntesteg 0,25 procentenheter, och 0,50 när skuggräntan avviker mer än 0,75 procentenheter. Åtta beslut per år på dag i året 21, 52, 84, 115, 147, 178, 210 och 241.
- Kovenanter: LTV ≤ 0,65 och ICR ≥ 1,5. Swap: nominellt 1 MSEK per kontrakt, säkerhet 3 %, rörlig ränta = styrränta + 0,002.
- Sammanläggning när kursen i SEK är under 1 i 21 börsdagar, med faktor 10 eller 100 så att kursen hamnar på minst 10 kr i SEK.
- Commit-meddelanden följer Conventional Commits på svenska. Git flow: arbetet sker på `feature/fastigheter-och-rantor` och release sker via `release/0.7.0`.
- All text i gränssnittet är på svenska och skrivs med meningsversal.
- Testerna körs i två delar på grund av tidsgränsen: `npx vitest run tests/engine tests/save tests/worker` och `npx vitest run tests/ui tests/media tests/data`.

## Review Focus

1. **Migrerad sparfil från v0.5/v0.6 mitt i ett kvartal.** Rapporter som borde ha publicerats får inte försvinna eller publiceras två gånger. Centralbankernas nästa beslutsdag ska ligga i framtiden. *Test i Task 1 och Task 3.*
2. **Sammanläggning när spelaren har blankat aktien, har ett kurslarm eller ett öppet bud.** Antal, snittkurs, larmnivå och budpris ska räknas om exakt, och värdet ska vara oförändrat. *Test i Task 4.*
3. **En strategi där sista benet saknar täckning.** Ingen position ändras och felet säger vilket ben som misslyckades. *Test i Task 9.*
4. **En räntechock som kedjan "Räntechocken" orsakar.** Fastighetsbolagen ska få kovenantbrott och sälja fastigheter, men högst hälften av dem går i konkurs inom två år. *Test i Task 5.*
5. **Smutsigt knep mot ett bolag spelaren själv kontrollerar, eller under handelsförbud.** Knepet nekas med ett tydligt fel. *Test i Task 10.*

---

### Task 1: Världsversion 6 och typer

**Files:**
- Modify: `src/engine/types.ts`, `src/engine/world.ts`, `src/save/migrate.ts`, `src/save/validate.ts`
- Test: `tests/engine/etapp7-world.test.ts`, `tests/save/migrate-v6.test.ts`

**Interfaces:**
- Produces, i `types.ts`:
  - `CentralBankState { country: Country; name: string; shadowRate: number; nextDecisionDay: number; path: number[]; lastDecision?: { day: number; rate: number; expected: number; surprise: number } }`
  - `PropertyBook { valueLocal: number; noi: number; yieldReq: number; fixedShare: number; fixedRate: number; ladder: { day: number; amount: number }[]; breachQuarters: number }`
  - `RateFix { share: number; rate: number; untilDay: number }`
  - `PendingReport { report: QuarterlyReport; consensus: number; publishDay: number }`
  - `HousingState { index: number; peak: number }`
  - `Rumour { day: number; companyId: string; dir: 1 | -1 }`
  - `Lawsuit { id: string; companyId: string; startDay: number; rulingDay: number }`
  - `ShortReport { day: number; companyId: string; truthful: boolean }`
- Produces, i `CompanyState`: valfria fälten `property`, `rateFix`, `pendingReport`, `belowOneDays?: number` och `consensus?: number`.
- Produces, i `MacroState`: valfritt `housing?: Record<Country, HousingState>`.
- Produces, i `World`: `version: 1|…|6` och valfria fälten `centralBanks`, `rumours`, `lawsuits`, `shortReports` och `reportsToday?: { companyId: string; gap: number }[]`.
- Produces: `emptyV6(m: MacroState, day: number)` i `world.ts`.
- Produces: `toV6(w: World): World` i `migrate.ts`, som sätter `nextDecisionDay` till nästa beslutsdag efter `w.day` och skapar `housing` med index 100. Fastighetsböckerna initieras i Task 5, som ansluter till `toV6`.

- [ ] **Step 1:** Skriv testerna.
  - `createWorld ger version 6 med fem centralbanker och housing`: `w.version === 6`, `w.centralBanks.length === 5`, `w.macro.housing.SE.index === 100`.
  - `toV6 på en v5-värld dag 100`: alla `nextDecisionDay > 100`, och version blir 6.
  - `validate accepterar version 6`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL, eftersom versionen är 5.
- [ ] **Step 3:** Implementera typerna, `emptyV6`, `createWorld` (version 6), `toV6` (kedjat efter `toV5`) och `validate`.
- [ ] **Step 4:** Uppdatera de befintliga förväntningarna på version 5 till version 6 i testerna `capital-model`, `instruments-model`, `etapp2-protocol` och `etapp6-world`.
- [ ] **Step 5:** Kör `npx vitest run tests/engine tests/save`. Väntat utfall: PASS.
- [ ] **Step 6:** Commit: `feat: världsversion 6 med typer för räntor och fastigheter`.

### Task 2: Riksbanken och övriga centralbanker

**Files:**
- Create: `src/engine/centralBank.ts`
- Modify: `src/engine/macro.ts`, `src/engine/world.ts`, `src/engine/chains.ts`
- Test: `tests/engine/central-bank.test.ts`

**Interfaces:**
- Consumes: `CentralBankState` från Task 1.
- Produces:
  - `DECISION_DAYS = [21,52,84,115,147,178,210,241]`
  - `CB_NAMES: Record<Country,string>`: `SE` 'Riksbanken', `FI` 'ECB', `DK` 'Nationalbanken', `NO` 'Norges Bank', `IS` 'Seðlabanki'
  - `nextDecisionDay(day: number, country: Country): number`
  - `ratePath(cb, macro): number[]`, som ger de fyra kommande besluten avrundade till 0,25
  - `stepCentralBanks(w: World): World`
  - `stepMacro` uppdaterar `shadowRate` (Taylorregeln, som i dag) och lämnar `policyRate` orörd. `policyRate` ändras bara av `stepCentralBanks`.
- Effekt av ett beslut:
  - `policyRate` flyttas mot skuggräntan med 0,25, eller 0,50 när avvikelsen är över 0,75 procentenheter.
  - `surprise = rate − förväntan`, där förväntan är `path[0]` från förra beslutet.
  - Kursdrift per bransch och sentiment enligt specen.
  - En nyhet med bild-id `rantebesked`.
  - Ny bana och ny `nextDecisionDay`.
- Kedjeeffekten `rate` i `chains.ts` ändrar både `policyRate` och `shadowRate`, och skriver `lastDecision` med `expected` = den gamla räntan, som ett extra räntebesked.

- [ ] **Step 1:** Skriv testerna.
  - `räntan är oförändrad mellan beslutsdagar`: kör 20 dagar från dag 0. `policyRate` för SE ska vara konstant.
  - `beslut flyttar räntan högst 0,25 eller 0,5`: sätt `shadowRate` till räntan + 1 och kör till dag 21. Skillnaden ska vara 0,005.
  - `överraskning höjer drift för bank och sänker den för fastighet`: förväntan 2 %, beslut 2,5 %. `newsDrift` för fastighetsbolag ska minska och för bank öka.
  - `räntebanan har fyra steg som är multiplar av 0,0025`.
  - `kedjan räntan500 ger ett extra besked`: `lastDecision.surprise > 0.1`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL, eftersom modulen saknas.
- [ ] **Step 3:** Implementera. Anropa `stepCentralBanks` i `stepDay` direkt efter `stepMacro`.
- [ ] **Step 4:** Kör `npx vitest run tests/engine`. Väntat utfall: PASS. Realismtestet över tio år ska fortsätta att gå igenom. Om dess intervall rubbas: skriv en ruling om ändrad tolerans i ledgern, men bara om utfallet fortfarande är rimligt.
- [ ] **Step 5:** Commit: `feat: centralbanker med beslutsdagar, räntebana och överraskningar`.

### Task 3: Rapportdagar och konsensus

**Files:**
- Create: `src/engine/reports.ts`
- Modify: `src/engine/world.ts` (kvartalsblocket), `src/engine/intraday.ts`
- Test: `tests/engine/reports.test.ts`

**Interfaces:**
- Produces:
  - `reportOffset(companyId: string): number`, som ger 1–15
  - `consensusFor(c, m, day): number`, som ger förväntat nettoresultat med brus på ±10 % från en egen ström
  - `publishReports(w: World): World`
- Kvartalsskiftet:
  - `applyQuarter` körs som i dag, men resultatet läggs i `pendingReport` med `publishDay = day + reportOffset` i stället för i `lastReport`.
  - `consensus` för nästa kvartal sätts.
  - Utdelningsberäkningen använder `pendingReport?.report ?? lastReport`, så att utdelningsdagen fungerar som i dag.
- `publishReports`:
  - Gäller bolag där `publishDay === w.day`.
  - Sätter `lastReport`, med `surprise = (netIncome − consensus) / |consensus|` begränsat till ±1.
  - Skriver en nyhet när `|surprise| > 0,25`.
  - Skriver `reportsToday` med `gap = surprise × 0,08`.
- `startDay` i `intraday.ts` lägger `gap` på öppningskursen.

- [ ] **Step 1:** Skriv testerna.
  - `rapporten syns inte vid kvartalsskiftet utan på publiceringsdagen`.
  - `överraskning ger kursgap vid öppning`: med `intraday` ska `from` vara skilt från gårdagens stängning.
  - `migrerad värld med lastReport och utan pendingReport publicerar inget dubbelt`.
  - `utdelningen använder den nya rapportens utdelning även före publicering`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör `npx vitest run tests/engine tests/worker`. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: rapportsäsong med konsensus och kursgap på rapportdagen`.

### Task 4: Sammanläggning av aktier

**Files:**
- Create: `src/engine/split.ts`
- Modify: `src/engine/world.ts`
- Test: `tests/engine/split.test.ts`

**Interfaces:**
- Produces:
  - `reverseSplitFactor(priceSEK: number): 10 | 100`
  - `applyReverseSplit(w: World, companyId: string, factor: number): World`
  - `checkReverseSplits(w: World): World`, som räknar upp `belowOneDays` och delar när värdet når 21
- `applyReverseSplit` gör följande:
  - Delar `shareClasses[].shares` med faktorn. Avrundning nedåt ger en kontant restlikvid.
  - Multiplicerar `price`, `history`, `highestPaid`, öppna `offers[].price` och `alerts[].price` med faktorn.
  - Delar positionernas `qty` och multiplicerar `avgCost`. Bråkdelar betalas ut kontant till kurs.
  - Löser in optioner på aktien kontant till `optionValueSEK` och skriver en nyhet.

- [ ] **Step 1:** Skriv testerna.
  - `sammanläggning bevarar värdet för lång position, blankad position, kurslarm och bud`: värdet ska vara oförändrat inom 1 SEK.
  - `faktor 100 när kursen är under 0,1 kr`.
  - `optioner på aktien löses in kontant`.
  - `kursen under 1 kr i 20 dagar delar inte, i 21 dagar delar`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera. Anropa `checkReverseSplits` i `stepDay` efter prissättningen.
- [ ] **Step 4:** Kör `npx vitest run tests/engine`. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: sammanläggning av aktier för pennyaktier`.

### Task 5: Fastighetsbok, kovenanter och refinansiering

**Files:**
- Create: `src/engine/property.ts`
- Modify:
  - `src/engine/company.ts` (räntekostnad via `interestRate`)
  - `src/engine/world.ts`
  - `src/engine/corporate.ts` (nya CorpOp)
  - `src/engine/instruments/bonds.ts` (spread vid kovenantbrott)
  - `src/save/migrate.ts`
- Test: `tests/engine/property.test.ts`

**Interfaces:**
- Produces:
  - `initPropertyBook(c: CompanyState, m: MacroState): PropertyBook | undefined`. Gäller bara branschen fastighet. LTV ska bli 0,40–0,55 och stegen ska vara 12 kvartalsvisa tranchar.
  - `interestRate(c, m): number`. Blandar bunden och rörlig ränta utifrån `property` eller `rateFix`. Utan någon av dem används `policyRate + 0.02`, som i dag.
  - `ltv(c)`, `icr(c, m)` och `inBreach(c, m): boolean`.
  - `stepProperty(c, m): CompanyState`, som körs dagligen:
    - avkastningskravet rör sig mot målet
    - värdet = driftnetto / avkastningskrav
    - värdeförändringen går till `equity`
  - `propertyQuarter(w, c): { world: World; news: NewsItem[] }`, som hanterar kovenanter, refinansiering och tvångsförsäljning.
- Nya CorpOp:
  - `{ kind: 'sellProperty'; share: number }`, rabatt 5 %
  - `{ kind: 'buyProperty'; amountLocal: number }`, premie 3 %, finansieras 50 % med lån
  - `{ kind: 'rateHedge'; share: number; years: 2|5|10 }`, som sätter `rateFix` eller `fixedShare` till swapräntan
- `fairValuePerShare` för fastighetsbolag väger in substansvärdet (`valueLocal − debt + cash`) till 50 %.
- `creditSpread` får +3 procentenheter vid kovenantbrott.
- `toV6` anropar `initPropertyBook`.

- [ ] **Step 1:** Skriv testerna.
  - `nya fastighetsbolag får LTV mellan 0,40 och 0,55`.
  - `höjd ränta sänker fastighetsvärdet och höjer LTV`: höj styrräntan med 2 procentenheter och kör 252 dagar.
  - `kovenantbrott två kvartal i rad ger tvångsförsäljning till 15 % rabatt`.
  - `stängd marknad: tranchen betalas med kassan, annars försäljning till 20 % rabatt`.
  - `sellProperty sänker skulden och värdet`.
  - `rateHedge låser räntan: interestRate påverkas inte av en räntehöjning`.
  - `räntechockkedjan dödar högst hälften av fastighetsbolagen på två år` (Review Focus 4).
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera. Anropa `stepProperty` i bolagsloopen i `stepDay` och `propertyQuarter` i kvartalsblocket.
- [ ] **Step 4:** Kör `npx vitest run tests/engine tests/save`. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: fastighetsbok med belåningsgrad, räntetäckning och refinansiering`.

### Task 6: Bostadspriser och bankernas bolånebok

**Files:**
- Create: `src/engine/housing.ts`
- Modify: `src/engine/macro.ts` (eller `world.ts`), `src/engine/instruments/banks.ts`, `src/engine/instruments/bonds.ts`
- Test: `tests/engine/housing.test.ts`

**Interfaces:**
- Produces:
  - `stepHousing(m: MacroState, day: number): MacroState`, med egen slumpström
  - `housingDrawdown(m, country): number`
- `bankQuarter` multiplicerar förlusterna på bolån med `1 + 10·max(0, drawdown − 0,1)`.
- Spreaden på `BOST-SE` blir `0,004 + 0,02·max(0, drawdown − 0,1)`.

- [ ] **Step 1:** Skriv testerna.
  - `hög ränta får bostadspriserna att falla`.
  - `fall på 20 % fördubblar bankens förluster på bolån`.
  - `spreaden på bostadsobligationer ökar vid fall`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: bostadsprisindex och kreditförluster på bolån`.

### Task 7: Ränteswappar

**Files:**
- Create: `src/engine/instruments/swaps.ts`
- Modify: `src/engine/instruments/trading.ts` (PRICERS, säkerhet, avveckling), `src/engine/world.ts`
- Test: `tests/engine/swaps.test.ts`

**Interfaces:**
- Produces:
  - `swapKey(country: Country, years: 2|5|10, fixed: number, startDay: number)`, som ger `SWP:<cc>:<years>:<fixed>:<start>`
  - `parseSwapKey`
  - `swapRate(w, country, yearsLeft): number`, som är medelvärdet av räntebanan plus `termPremium`
  - `swapValueSEK(w, key): number` per kontrakt, med positivt värde för den som betalar fast när räntan stigit
  - `settleSwaps(w): World`, som betalar `(rörlig − fast)·1e6/4·qty` vid kvartalsskiftet och stänger swappen vid förfall
- I `trading.ts`:
  - `PRICERS.SWP` ger en `Quote` med pris 0 vid start, så att en swap inte kostar något att ingå.
  - `derivMarginSEK` räknar 3 % av det nominella beloppet per kontrakt.

- [ ] **Step 1:** Skriv testerna.
  - `ny swap har värdet 0 vid start`.
  - `räntehöjning ger positivt värde för den som betalar fast`.
  - `kvartalsbetalning netto`.
  - `säkerhet 3 % av nominellt belopp`.
  - `swappen stängs vid förfall`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: ränteswappar med marknadsvärdering och kvartalsbetalning`.

### Task 8: Konvertering av konvertibler

**Files:**
- Modify: `src/engine/instruments/bonds.ts`, `src/engine/world.ts`, `src/engine/types.ts` (Action `convert`)
- Test: `tests/engine/convertibles.test.ts`

**Interfaces:**
- Produces:
  - Action `{ type: 'convert'; accountId: string; bondId: string; qty: number }`
  - `convertBond(w, accountId, bondId, qty): { world; error? }`
- `convertBond` gör följande:
  - Ger aktier `n = qty·faceSEK / (convertPrice·fx)` i första noterade aktieslaget, så att `shares` ökar.
  - Minskar bolagets skuld och obligationens `outstanding`.
  - Sätter `avgCost = obligationens avgCost / n per aktie`.
- `settleBonds` konverterar automatiskt vid förfall om konverteringsvärdet är större än nominellt belopp.

- [ ] **Step 1:** Skriv testerna.
  - `konvertering ger aktier och späder ut`.
  - `nekas för obligation som inte är konvertibel`.
  - `automatisk konvertering vid förfall när den lönar sig, annars återbetalning`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: konvertering av konvertibler`.

### Task 9: Optionsstrategier

**Files:**
- Create: `src/engine/instruments/strategies.ts`
- Modify: `src/engine/world.ts` (Action `strategy`), `src/engine/types.ts`
- Test: `tests/engine/strategies.test.ts`

**Interfaces:**
- Produces:
  - `StrategyKind = 'kopspread'|'saljspread'|'straddle'|'strangle'|'butterfly'|'condor'|'tackt-kop'|'skyddande-salj'`
  - `strategyLegs(w, underlying, kind, expiryDay, qty): { key: string; qty: number }[] | { error: string }`. Lösenpriserna väljs ur `strikes(spot)` runt kursen.
  - `payoffAtExpiry(legs, spotSEK: number): number`, som är rent och används av diagrammet
  - Action `{ type: 'strategy'; accountId; underlying; kind; expiryDay; qty }`
- Atomicitet: benen läggs i tur och ordning med `tradeDeriv` på en kopia av världen. Om något ben misslyckas returneras den ursprungliga världen och felet `Ben N: <fel>`.
- `tackt-kop` kräver att kontot äger aktier som täcker benen. Annars blir det fel.

- [ ] **Step 1:** Skriv testerna.
  - `butterfly ger fyra kontrakt i tre lösenpriser`.
  - `payoff för köpspread är begränsad uppåt och nedåt`.
  - `misslyckat sista ben lämnar kontot orört` (Review Focus 3).
  - `täckt köpoption nekas utan aktier`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: optionsstrategier med ett klick`.

### Task 10: Smutsiga knep

**Files:**
- Create: `src/engine/dirty.ts`
- Modify:
  - `src/engine/world.ts` (Action `dirty`, kontroll i `onHumanOrder`, steg i `stepDay`)
  - `src/data/concepts.ts` (begrepp `marknadsmanipulation`)
- Test: `tests/engine/dirty.test.ts`

**Interfaces:**
- Produces:
  - Action `{ type: 'dirty'; kind: 'rykte'|'stamning'|'blankningsrapport'; companyId: string; dir?: 1|-1 }`
  - `dirtyTrick(w, action): { world; error? }`
  - `isWeak(c, m): boolean`
  - `stepDirty(w): World`, som hanterar domar, blankningsrapporter som går tillbaka och utgångna rykten
  - `rumourTradeCheck(w, companyId): World`, som anropas från `onHumanOrder`
- Knepet nekas med fel när:
  - spelaren har handelsförbud
  - spelaren kontrollerar bolaget
  - bolaget inte är noterat
  - spärrtiden för rykten (21 dagar) inte har gått ut
  - blankningsrapport ska publiceras utan att spelaren blankar aktien
- Värden enligt specens tabell. Domar och utfall slumpas från en egen ström.

- [ ] **Step 1:** Skriv testerna.
  - `rykte ger drift och tillsynsmätaren +15`.
  - `handel inom 10 dagar efter rykte ger +30 för marknadsmanipulation`.
  - `stämning kostar 2 MSEK och ger dom efter 126 dagar`.
  - `blankningsrapport mot svagt bolag ger fall utan att tillsynsmätaren stiger`.
  - `vilseledande rapport mot starkt bolag går tillbaka och ger +35 och karma −10`.
  - `nekas mot eget bolag och under handelsförbud` (Review Focus 5).
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: smutsiga knep med risk att åka fast`.

### Task 11: Worker-vyer och protokoll

**Files:**
- Create: `src/worker/ratesView.ts`
- Modify: `src/worker/protocol.ts`, `src/worker/instrumentsView.ts`
- Test: `tests/worker/etapp7-protocol.test.ts`

**Interfaces:**
- Produces:
  - `ratesView(w): { banks: { country; name; rate; nextDecisionDay; path; lastDecision? }[]; housing: Record<Country, { index; drawdown }>; swaps: SwapRow[] }`
  - `reportCalendar(w, days = 15): { companyId; name; day; consensusEps }[]`
  - `propertyView(c, m)` i `CompanyDetail`: `{ valueLocal; ltv; icr; yieldReq; fixedShare; ladder; breach }`
  - `WorldView` får `rates` och `reportCalendar`
  - `CompanyRow` får `pendingReportDay?`
  - De nya actions (`strategy`, `convert`, `dirty`) slussas genom `protocol.ts` som övriga actions
- `subtick` pausar när ett räntebesked kommer för SE, som för dilemman, så att spelaren hinner se det.

- [ ] **Step 1:** Skriv testerna.
  - `vyn visar fem centralbanker och bana`.
  - `rapportkalendern sorteras på dag`.
  - `fastighetsvyn finns bara för fastighetsbolag`.
  - `actions strategy, convert och dirty går igenom protokollet`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör `npx vitest run tests/worker`. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: vyer för räntor, rapportkalender och fastigheter`.

### Task 12: Gränssnitt

**Files:**
- Create:
  - `src/ui/Riksbank.tsx`
  - `src/ui/SwapPanel.tsx`
  - `src/ui/StrategyBuilder.tsx` (med SVG-diagram över vinst och förlust)
  - `src/ui/PropertyPanel.tsx`
  - `src/ui/DirtyTricks.tsx`
  - `src/ui/ReportCalendar.tsx`
- Modify:
  - `src/ui/Rantor.tsx`, `Derivat.tsx`, `CompanyView.tsx`, `Boardroom.tsx`, `Portfolio.tsx` (konverteringsknapp)
  - `src/ui/modern/Overview.tsx`, `Market.tsx`
  - `src/ui/styles.css`, `src/ui/modern.css`
- Test: `tests/ui/etapp7.test.tsx` (jsdom)

**Interfaces:**
- Consumes: vyerna från Task 11 och `payoffAtExpiry` från Task 9 (importeras i UI:t, eftersom funktionen är ren).
- Texter i komponenterna:
  - Knappar: "Lägg strategin", "Konvertera", "Sprid ryktet", "Stäm bolaget", "Publicera rapporten", "Sälj fastigheter", "Köp fastigheter", "Bind räntan".
  - Varningen i DirtyTricks: "Knepen är olagliga eller oetiska. Finansinspektionen och domstolen kan fälla dig."
  - Tomt läge i rapportkalendern: "Inga rapporter de närmaste 15 dagarna."

- [ ] **Step 1:** Skriv testerna.
  - `Riksbankskortet visar nästa beslut och banan`.
  - `strategibyggaren ritar diagrammet och skickar action strategy`.
  - `fastighetspanelen visar LTV och kovenantbrott`.
  - `smutsiga knep visar varning och skickar action dirty`.
  - `rapportkalendern visar tomt läge`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera i det moderna temats tokens och kontrollera i det klassiska temat.
- [ ] **Step 4:** Kör `npx vitest run tests/ui`, `npx tsc --noEmit` och `npm run build`. Väntat utfall: PASS.
- [ ] **Step 5:** Kontrollera visuellt med Playwright (shots9.py och shots11.py, anpassade för de nya sidorna), i båda temana och i bredderna 1440 och 390.
- [ ] **Step 6:** Commit: `feat: gränssnitt för räntor, strategier, fastigheter och smutsiga knep`.

### Task 13: Bilder, ordlista och begrepp

**Files:**
- Modify: `src/media/illustrations.ts`, `docs/bildprompter.md`, `src/data/glossary.ts`, `src/data/concepts.ts`
- Test: `tests/media/etapp7-media.test.ts`, `tests/data/glossary.test.ts` (utökas)

**Interfaces:**
- Nya bild-id med reserv: `rantebesked`, `rapportdag`, `fastighet-kris`, `stamning`, `blankningsrapport`, `sammanlaggning`, `bostadspriser`, `konvertering`. Prompterna läggs i grupp H i bildprompter.md, i samma stil som tidigare.
- Nya ordlisteord:
  - belaningsgrad, rantetackningsgrad, kovenant
  - ranteswap, stibor, konvertering, sammanlaggning, konsensus, rantebana
  - marknadsmanipulation, trakasserande-stamning, blankningsrapport
  - butterfly, condor, straddle, strangle
- Nya begreppskort: `kovenant`, `rantebesked` och `marknadsmanipulation`.

- [ ] **Step 1:** Skriv testerna.
  - `nya nyheter väljer rätt bild-id`.
  - `alla nya ord finns i ordlistan`.
- [ ] **Step 2:** Kör testerna. Väntat utfall: FAIL.
- [ ] **Step 3:** Implementera.
- [ ] **Step 4:** Kör testerna. Väntat utfall: PASS.
- [ ] **Step 5:** Commit: `feat: bilder, ordlista och begreppskort för räntor och fastigheter`.

### Task 14: Dokumentation och release

**Files:**
- Modify: `README.md` (funktioner, skärmbilder, testantal, färdplan v0.7 ✅), `docs/HANDBOK.md` (kapitel 29–33), `CHANGELOG.md` (0.7.0), `docs/images/*.png`

- [ ] **Step 1:** Ta skärmdumparna `riksbanken.png`, `strategier.png` och `fastigheter.png` med Playwright.
- [ ] **Step 2:** Skriv handbokskapitlen: Riksbanken och räntan, Fastighetsbolag, Swappar och konvertibler, Optionsstrategier, Smutsiga knep. Lägg till en rad om rapportdagar och sammanläggning i kapitel 2.
- [ ] **Step 3:** Kör hela sviten i två delar, `npx tsc --noEmit` och `npm run build`. Väntat utfall: allt grönt.
- [ ] **Step 4:** Commit: `docs: handbok, README och ändringslogg för 0.7.0`.

## Slutkontroll

- Fristående granskning av hela grenen (Review Focus ovan).
- Release med git flow: `release/0.7.0`, sedan "build: version 0.7.0", merge till `main`, taggen `v0.7.0` med meddelandet "v0.7.0 – Fastigheter och räntor", och merge tillbaka till `develop`. Ingen push. Det gör användaren.
