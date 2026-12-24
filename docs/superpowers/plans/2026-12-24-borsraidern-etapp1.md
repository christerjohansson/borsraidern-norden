# Börsraidern Norden – Etapp 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ett spelbart, offline webbläsarspel där spelaren handlar riktiga nordiska aktier i en fundamentalt driven simulering, gör uppköp enligt nordiska regler, möter AI-motspelare och händelser, i spelläge eller sandlåda, med 3D-stad och handelsterminal.

**Architecture:** Deterministisk simuleringsmotor i ren TypeScript (`src/engine`) som körs i en Web Worker och kommunicerar med UI via meddelanden. UI är en Preact-terminal (`src/ui`) plus en Three.js-scen (`src/scene`). Data (bolag, regler, händelser, ordlista) ligger i `src/data`. Sparning i IndexedDB.

**Tech Stack:** Node ≥20, Vite 6, TypeScript 5 (strict), Preact 10, Three.js, Vitest, @testing-library/preact, fake-indexeddb, idb.

**Spec:** `docs/superpowers/specs/2026-12-24-borsraidern-design.md` (etapp 1 = §9 punkt 1).

## Global Constraints
- Allt UI-språk på svenska.
- Fungerar helt offline; inga nätanrop vid körning.
- Riktiga bolagsnamn; varje bolag har `dataQuality: 'känd' | 'uppskattad' | 'fiktiv'`, visas i UI.
- Startskärm och "Om"-ruta: "Simulering i utbildningssyfte. Allt som händer efter start är påhittat och är inte investeringsråd."
- Händelser som namnger ett riktigt bolag som spelaren inte kontrollerar får inte vara av typen skandal/brott.
- Alla regel- och skattevärden ligger i `src/data/rules.ts` med `source` och `asOf`.
- Motorn är deterministisk: samma `seed` + samma åtgärder ⇒ samma värld.
- Basvaluta SEK; NOK, DKK, EUR, ISK med rörlig växelkurs.
- Startkapital i spelläge: 10 000 000 / 100 000 000 / 1 000 000 000 SEK; 0–4 AI-motspelare.
- Spelläge kan fortsätta efter uppnått mål; sandlåda har inget slut.
- Git i den anslutna Windows-mappen kräver raderingsrätt (lock-filer): be om `device_request_delete_permission` för projektmappen innan Task 1 committar.

## Review Focus
1. Krasch när spelaren är belånad: kassa/belåning går över gräns ⇒ tvångsförsäljning, aldrig negativ kurs, NaN eller negativt antal aktier. (Test i Task 7 och 8.)
2. Bolag tas över/tvångsinlöses/går i konkurs medan spelaren har innehav, blankning eller öppen order ⇒ positioner regleras till budpris/0, order makuleras, blankning stängs. (Test i Task 10.)
3. Mycket långt sandlådespel (100 år) ⇒ inga NaN/Infinity, kurshistorik begränsad i storlek, simuleringstid stabil. (Test i Task 13.)
4. Stor order i illikvitt First North-bolag ⇒ kraftig slippage, kursen rör sig, ordern kan inte köpa mer än tillgängligt flöde per dag. (Test i Task 8.)
5. Korrupt eller äldre sparfil vid import ⇒ tydligt svenskt felmeddelande, befintliga sparningar orörda. (Test i Task 16.)

---

## Filstruktur
```
package.json, tsconfig.json, vite.config.ts, vitest.config.ts, index.html
src/engine/rng.ts           seedad PRNG
src/engine/types.ts         alla delade typer
src/engine/money.ts         valutaomräkning
src/engine/macro.ts         makro per land, räntor, FX, cykel
src/engine/company.ts       fundamenta, kvartalsrapport
src/engine/pricing.ts       värdering, kursrörelse, likviditet
src/engine/accounts.ts      konton (ISK/AF), order, blankning, belåning, skatt
src/engine/ownership.ts     ägarregister, röstandel, regelkontroller
src/engine/takeover.ts      uppköpserbjudanden, budstrid, tvångsinlösen
src/engine/events.ts        händelsemotor
src/engine/ai.ts            AI-motspelare
src/engine/world.ts         världsstatus, stepDay, åtgärder, mål
src/data/sectors.ts         branscher
src/data/companies/{se,fi,dk,no,is}.json
src/data/loadCompanies.ts   validering + laddning
src/data/rules.ts           regler & skatt per land
src/data/events.json        händelsemallar
src/data/glossary.ts        ordlista
src/worker/protocol.ts, engine.worker.ts, client.ts
src/save/saves.ts           IndexedDB, export/import
src/ui/*                    Preact-terminal
src/scene/*                 Three.js-stad
tests/** speglar src/**
```

---

### Task 1: Projektgrund och seedad slump

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.ts`, `src/engine/rng.ts`, `tests/engine/rng.test.ts`, `.gitignore`

**Interfaces:**
- Produces: `interface Rng { next(): number /*[0,1)*/; normal(): number /*N(0,1)*/; int(min:number,max:number): number; state(): number }`, `createRng(seed:number): Rng`, `restoreRng(state:number): Rng`

- [ ] Step 1: Kontrollera `node -v` (≥20) i projektmappen; `git init`; skapa Vite-projekt (vanilla-ts) + beroenden ur Tech Stack.
- [ ] Step 2: Skriv test `rng.test.ts`: `createRng(42)` ger samma 1000 värden två gånger; `restoreRng(r.state())` fortsätter identiskt; medel av 10 000 `normal()` inom ±0,05 av 0, std inom 0,95–1,05; `int(1,6)` ger bara 1..6.
- [ ] Step 3: `npx vitest run tests/engine/rng.test.ts` ⇒ FAIL.
- [ ] Step 4: Implementera med mulberry32 (state = uint32) och Box–Muller.
- [ ] Step 5: Test ⇒ PASS; `npm run build` lyckas.
- [ ] Step 6: Commit "projektgrund och seedad slump".

### Task 2: Typer, branscher och bolagsladdare

**Files:** Create `src/engine/types.ts`, `src/data/sectors.ts`, `src/data/loadCompanies.ts`, `tests/data/loadCompanies.test.ts`

**Interfaces:**
- Produces:
  - `type Country='SE'|'FI'|'DK'|'NO'|'IS'`; `type Currency='SEK'|'EUR'|'DKK'|'NOK'|'ISK'`; `type ListName='Large'|'Mid'|'Small'|'FirstNorth'|'Growth'`; `type DataQuality='känd'|'uppskattad'|'fiktiv'`
  - `interface ShareClass{cls:string; shares:number; votesPerShare:number; listed:boolean}`
  - `interface CompanySeed{id:string; name:string; ticker:string; country:Country; list:ListName; sector:SectorId; currency:Currency; shareClasses:ShareClass[]; marketCap:number /*lokal valuta*/; revenue:number; ebit:number; netDebt:number; dividendPerShare:number; dataQuality:DataQuality}`
  - `SECTORS` (≈20 id:n, t.ex. `bank, forsakring, investmentbolag, fastighet, verkstad, fordon, telekom, it, spel, halsovard, lakemedel, medtech, ravaror, energi, olja, sjofart, detaljhandel, konsument, livsmedel, bygg`) med `{id, namn, cykliskhet:0..1, typiskEvEbit:number, typiskMarginal:number}`
  - `loadCompanies(raw: unknown[]): CompanySeed[]` – kastar `Error` med svenskt meddelande som namnger bolaget och fältet vid fel.
- [ ] Step 1: Test: giltigt bolag laddas; saknat `ticker` ⇒ fel som innehåller "ticker"; okänd `sector` ⇒ fel; `dataQuality:'gissad'` ⇒ fel; dubblett-`id` ⇒ fel; `shareClasses` tom ⇒ fel; negativ `marketCap` ⇒ fel.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 3: Bolagsdata för Norden (400–600 bolag)

**Files:** Create `src/data/companies/se.json`, `fi.json`, `dk.json`, `no.json`, `is.json`, `src/data/companies/index.ts`, `tests/data/companies.test.ts`

**Interfaces:**
- Consumes: `loadCompanies`, `CompanySeed`
- Produces: `ALL_COMPANIES: CompanySeed[]`

Regler för innehållet: riktiga noterade bolag som du känner till säkert (huvudlistor först, därefter kända First North/Euronext Growth-bolag). Riktiga aktieslag där kända (t.ex. A=10 röster, B=1). Siffror ungefär 2025: `dataQuality:'känd'` om du är säker, `'uppskattad'` om ungefärlig, `'fiktiv'` (realistisk för bransch/storlek) om okänd. Hitta aldrig på bolagsnamn.
- [ ] Step 1: Test: totalt ≥400 bolag; per land minst SE 200, FI 50, DK 50, NO 60, IS 10; unika `id` och `ticker` per land; alla laddas utan fel; ≥30 bolag har list `FirstNorth`/`Growth`; inga två bolag med samma `name`.
- [ ] Step 2: FAIL ⇒ fyll filerna (ett land i taget, kör test efter varje) ⇒ PASS.
- [ ] Step 3: Commit.

### Task 4: Regler och skatt per land

**Files:** Create `src/data/rules.ts`, `tests/data/rules.test.ts`

**Interfaces:**
- Produces: `interface CountryRules{flagThresholds:number[]; mandatoryBidThresholds:number[]; squeezeOutThreshold:number; corporateTax:number; shortReportThreshold:number; source:string; asOf:string}`; `RULES: Record<Country,CountryRules>`; `SE_PERSONAL_TAX={capitalGains:0.30, iskFreeLevel:300_000, iskRateMarkup:0.01, statslaneranta2025nov:0.0255}`
- [ ] Step 1: Test exakta värden: SE budplikt `[0.30]`, FI `[0.30,0.50]`, DK `[1/3]`, NO `[1/3,0.40,0.50]`, IS `[0.30]`; tvångsinlösen alla `0.90` (strikt över); SE flaggning `[0.05,0.10,0.15,0.20,0.25,0.30,0.50,2/3,0.90]`; bolagsskatt SE `0.206`, FI `0.20`, DK `0.22`, NO `0.22`, IS `0.20`; blankningsrapport `0.005`; ISK-skatt 2026 på 400 000 kr = 1 065 kr via hjälpfunktion `iskTax(avgCapital:number, statslaneranta:number):number`.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS. Markera IS-värden med `asOf` och kommentar "verifiera".
- [ ] Step 3: Commit.

### Task 5: Makro och valutor

**Files:** Create `src/engine/macro.ts`, `src/engine/money.ts`, `tests/engine/macro.test.ts`

**Interfaces:**
- Produces: `interface MacroState{date:string; perCountry:Record<Country,{gdpGrowth:number; inflation:number; policyRate:number; cyclePhase:number /*0..2π*/}>; fx:Record<Currency,number> /*SEK per enhet*/; commodities:{oil:number; gold:number; copper:number; electricity:number}; sentiment:number /*-1..1*/}`; `initialMacro(date:string): MacroState`; `stepMacro(m:MacroState, rng:Rng): MacroState` (en börsdag); `toSEK(amount:number, cur:Currency, m:MacroState): number`
- [ ] Step 1: Test: 2520 steg (10 år) ⇒ styrränta alltid inom [-0.01, 0.12], inflation [-0.03, 0.15], fx > 0; deterministiskt med samma seed; cykeln ger minst en lågkonjunktur (gdpGrowth<0 under ≥60 dagar) på 10 år för seed 1; `toSEK(1,'SEK')===1`.
- [ ] Step 2: FAIL ⇒ implementera (mean-reverting processer + sinuscykel med brus; centralbank följer inflation med eftersläpning) ⇒ PASS.
- [ ] Step 3: Commit.

### Task 6: Bolagsfundamenta och kvartalsrapporter

**Files:** Create `src/engine/company.ts`, `tests/engine/company.test.ts`

**Interfaces:**
- Consumes: `CompanySeed`, `MacroState`, `SECTORS`, `RULES`
- Produces: `interface CompanyState extends CompanySeed{price:number /*per aktie, lokal valuta*/; history:number[] /*dagskurser, max 2520*/; cash:number; debt:number; equity:number; ttmRevenue:number; ttmEbit:number; ttmNetIncome:number; status:'listed'|'delisted'|'bankrupt'; controllerId:string|null; dailyLiquidity:number /*andel av aktier/dag*/}`; `initCompany(seed:CompanySeed): CompanyState`; `stepFundamentals(c:CompanyState, m:MacroState, rng:Rng): CompanyState` (daglig); `quarterlyReport(c:CompanyState, m:MacroState): {revenue:number; ebit:number; netIncome:number; eps:number; dividendPerShare:number; surprise:number}`
- [ ] Step 1: Test: intäktstillväxt högre i högkonjunktur än lågkonjunktur för cykliskt bolag (`cykliskhet` 0.9) men nästan lika för defensivt (0.1); räntekostnad = debt × (policyRate + 0.02); skatt = max(0, resultat före skatt) × `RULES[country].corporateTax`; eget kapital < 0 och kassa < 0 i 2 kvartal ⇒ `status:'bankrupt'`; `dailyLiquidity` Large > Small > FirstNorth.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 7: Kursbildning

**Files:** Create `src/engine/pricing.ts`, `tests/engine/pricing.test.ts`

**Interfaces:**
- Produces: `fairValuePerShare(c:CompanyState, m:MacroState): number` (EV/EBIT-multipel från bransch justerad mot ränta, minus nettoskuld, plus utdelningsstöd); `stepPrice(c:CompanyState, fair:number, m:MacroState, rng:Rng, netOrderFlow:number /*andel av aktier*/): number`; `MIN_PRICE=0.01`
- [ ] Step 1: Test: kurs startad 50 % under `fair` når inom 20 % av `fair` efter 250 dagar (seed 7); daglig volatilitet FirstNorth > Large (std över 500 dagar); positivt `netOrderFlow` höjer kursen mer i illikvitt bolag; högre styrränta ⇒ lägre `fairValuePerShare`; kursen aldrig < `MIN_PRICE`, aldrig NaN, även vid sentiment −1 i 500 dagar (Review Focus 1).
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 8: Konton, order, blankning, belåning och skatt

**Files:** Create `src/engine/accounts.ts`, `tests/engine/accounts.test.ts`

**Interfaces:**
- Consumes: `CompanyState`, `MacroState`, `SE_PERSONAL_TAX`, `iskTax`
- Produces: `type AccountType='ISK'|'AF'`; `interface Position{companyId:string; cls:string; qty:number /*negativ = blankning*/; avgCost:number}`; `interface Account{id:string; type:AccountType; cashSEK:number; loanSEK:number; positions:Position[]; realizedGainsYTD:number; iskCapitalSamples:number[]}`; `interface OrderResult{ok:boolean; filledQty:number; avgPrice:number; fee:number; error?:string}`; `placeOrder(acc:Account, c:CompanyState, cls:string, qty:number /*+köp, −sälj/blanka*/, m:MacroState, filledToday:number): {acc:Account; result:OrderResult; flow:number}`; `marginStatus(acc, prices, m): {ltv:number; maxLtv:number; call:boolean}`; `forceLiquidate(acc, companies, m): Account`; `yearEndTax(acc:Account, statslaneranta:number): number`
- Values: courtage 0,05 % min 39 kr; max belåning 50 % (Large), 30 % (Mid/Small), 0 % (FirstNorth/Growth); blankning ej på ISK; blankningsavgift 2 %/år; per bolag max fylls `dailyLiquidity × aktier − filledToday` per dag.
- [ ] Step 1: Test: köp utan pengar ⇒ `ok:false` med svenskt fel; köp minskar kassa med pris×antal+courtage; AF-vinst 10 000 kr ⇒ skatt 3 000 kr; ISK med snitt 400 000 kr ⇒ 1 065 kr; blankning på ISK ⇒ fel; LTV över max ⇒ `call:true` och `forceLiquidate` sänker LTV under max utan negativt antal; köp av 30 % av ett FirstNorth-bolag ⇒ `filledQty` < begärt och `avgPrice` > aktuell kurs (Review Focus 4).
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 9: Ägarregister och regelkontroller

**Files:** Create `src/engine/ownership.ts`, `tests/engine/ownership.test.ts`

**Interfaces:**
- Consumes: `RULES`, `CompanyState`
- Produces: `type OwnerId=string /*spelare, AI eller bolag*/`; `interface Holding{owner:OwnerId; companyId:string; cls:string; qty:number}`; `capitalShare(h:Holding[], owner, c): number`; `voteShare(h:Holding[], owner, c, controllers:Record<string,OwnerId>): number` (räknar med innehav via bolag ägaren kontrollerar >50 % röster); `type RuleEvent={kind:'flagga'|'budplikt'|'tvangsinlosen_ratt'|'blankningsrapport'; owner:OwnerId; companyId:string; threshold:number}`; `checkThresholds(before:number, after:number, capitalAfter:number, country:Country, owner, companyId): RuleEvent[]`
- [ ] Step 1: Test: SE 29 % → 31 % röster ⇒ `budplikt`; 31 % → 35 % ⇒ ingen ny budplikt; NO 33 % → 34 % ⇒ budplikt, 39 → 41 ⇒ budplikt, 49 → 51 ⇒ budplikt; FI 49 → 51 ⇒ budplikt; flaggning vid varje passerad gräns i båda riktningar; A-aktier (10 röster) 20 % av kapitalet kan ge >30 % röster ⇒ budplikt; 91 % röster men 89 % kapital ⇒ ingen `tvangsinlosen_ratt`; innehav via kontrollerat bolag räknas in.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 10: Uppköpserbjudanden, budstrid och tvångsinlösen

**Files:** Create `src/engine/takeover.ts`, `tests/engine/takeover.test.ts`

**Interfaces:**
- Consumes: `voteShare`, `capitalShare`, `checkThresholds`, `Account`, `CompanyState`
- Produces: `interface Offer{id:string; bidder:OwnerId; companyId:string; pricePerShare:number; consideration:'kontant'|'aktier'|'blandat'; minAcceptance:number; openDay:number; closeDay:number /*open+15..50 börsdagar*/; mandatory:boolean; status:'öppen'|'fullföljd'|'återkallad'|'överbjuden'}`; `validateOffer(o, world): string|null` (budpliktsbud: pris ≥ högsta betalda pris senaste 6 mån, inga villkor); `acceptanceRate(premium:number, boardRecommends:boolean, competing:boolean): number`; `resolveOffer(o, world): World`; `squeezeOut(world, bidder, companyId): World` (resterande ägare får budpris, bolaget `delisted`, öppna order makuleras, blankningar stängs till budpris)
- [ ] Step 1: Test: premie 0 % ⇒ acceptans < 0,2; premie 40 % + styrelsen rekommenderar ⇒ > 0,8; konkurrerande högre bud ⇒ första blir `överbjuden`; budpliktsbud under högsta pris senaste 6 mån ⇒ valideringsfel; bud fullföljt med >90 % kapital och röster ⇒ tvångsinlösen, spelarens kvarvarande aktier blir kassa till budpris, blankning stängd, `status:'delisted'` (Review Focus 2); konkurs ⇒ innehav värde 0 och blankning stängs med vinst.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 11: Händelser

**Files:** Create `src/engine/events.ts`, `src/data/events.json`, `tests/engine/events.test.ts`

**Interfaces:**
- Produces: `interface EventTemplate{id:string; scope:'makro'|'bransch'|'bolag'; kind:'neutral'|'positiv'|'negativ'|'skandal'; weight:number; titleSv:string; bodySv:string; effect:{gdp?:number; rate?:number; sentiment?:number; sectorDemand?:number; revenueShock?:number; commodity?:Partial<Record<'oil'|'gold'|'copper'|'electricity',number>>}; sectors?:SectorId[]; onlyIfControlledByPlayer?:boolean}`; `interface NewsItem{day:number; title:string; body:string; companyId?:string; sector?:SectorId}`; `rollEvents(world, rng): {world:World; news:NewsItem[]}`
- Innehåll: ≥60 mallar (räntebesked från varje centralbank, recession, inflationschock, oljechock, elprischock, pandemi, svart svan, strejk, ny reglering, teknikskifte, stororder, förlorad order, produktåterkallelse i bransch, VD-byte, vinstvarning).
- [ ] Step 1: Test: mallar med `kind:'skandal'` väljs aldrig för bolag med `controllerId` ≠ spelare (10 000 dragningar); deterministiskt med seed; frekvens styrs av `config.eventFrequency` (0 ⇒ inga händelser); `events.json` validerar (alla fält, ≥60 mallar, svensk text).
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 12: AI-motspelare

**Files:** Create `src/engine/ai.ts`, `tests/engine/ai.test.ts`

**Interfaces:**
- Produces: `type AiStyle='värdeinvesterare'|'raider'|'spekulant'|'industriell'`; `interface AiPlayer{id:string; name:string; style:AiStyle; accountId:string; aggression:number /*0..1*/}`; `type Action={type:'order'; accountId:string; companyId:string; cls:string; qty:number}|{type:'offer'; offer:Offer}|{type:'withdraw'; offerId:string}`; `decide(ai:AiPlayer, world:World, rng:Rng): Action[]`
- [ ] Step 1: Test: värdeinvesterare köper bolag med kurs < 0,7 × fair, inte > 1,3 × fair; raider lägger konkurrerande bud när spelaren har öppet bud på bolag raidern äger ≥10 % i (aggression 1); spelare med marginalkrav ⇒ raider blankar spelarens största innehav; AI bryter aldrig mot budplikt (alla `decide`-åtgärder passerar `validateOffer`/regelkontroll över 2520 dagar).
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 13: Världsmotor, lägen och mål

**Files:** Create `src/engine/world.ts`, `tests/engine/world.test.ts`

**Interfaces:**
- Consumes: allt ovan
- Produces: `interface GameConfig{mode:'spel'|'sandlåda'; goal?:'kontroll50'|'rikast10ar'; seed:number; startCapitalSEK:number; aiCount:0|1|2|3|4; aiDifficulty:'lätt'|'normal'|'svår'; eventFrequency:number; antitrust:boolean; startDate:string}`; `interface World{day:number; config:GameConfig; rngState:number; macro:MacroState; companies:CompanyState[]; holdings:Holding[]; accounts:Account[]; players:{id:string; name:string; isHuman:boolean; ai?:AiPlayer}[]; offers:Offer[]; news:NewsItem[] /*max 500*/; status:'pågår'|'mål_uppnått'|'förlorat'; continuedAfterGoal:boolean; version:1}`; `createWorld(cfg:GameConfig): World`; `applyAction(w:World, a:Action): {world:World; error?:string}`; `stepDay(w:World): World`; `netWorthSEK(w, ownerId): number`; `controlledMarketCapShare(w, ownerId): number`; `checkGoal(w): World`; `continueGame(w): World`
- [ ] Step 1: Test: `createWorld` med seed 1 två gånger ⇒ identisk JSON; spelläge `rikast10ar` ⇒ status `mål_uppnått` eller `förlorat` exakt dag 2520; `continueGame` ⇒ status `pågår`, `continuedAfterGoal:true`, inget nytt avgörande; `kontroll50`: konstruerad värld där spelaren kontrollerar bolag ≥50 % av total börsvärde (SEK) ⇒ `mål_uppnått`; sandlåda: 100 år (25 200 dagar) ⇒ status `pågår`, inga NaN/Infinity i kurser eller förmögenheter, varje `history.length ≤ 2520`, `news.length ≤ 500` (Review Focus 3); prestanda: 1 år med alla bolag och 4 AI < 10 s i Node.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 14: Web Worker-brygga

**Files:** Create `src/worker/protocol.ts`, `src/worker/engine.worker.ts`, `src/worker/client.ts`, `tests/worker/protocol.test.ts`

**Interfaces:**
- Produces: `type ToWorker={t:'new'; cfg:GameConfig}|{t:'load'; world:World}|{t:'action'; a:Action}|{t:'speed'; daysPerSecond:0|1|5|20}|{t:'skipQuarter'}`; `type FromWorker={t:'snapshot'; view:WorldView}|{t:'error'; message:string}`; `WorldView` = lätt projektion (kurser, spelarens konto, senaste 50 nyheter, öppna bud, status); `handleMessage(state, msg): {state; out:FromWorker[]}` (ren funktion, testbar); `EngineClient` med `send(msg)` och `onSnapshot(cb)`
- [ ] Step 1: Test `handleMessage`: `new` ⇒ snapshot; `action` med ogiltig order ⇒ `error` med svensk text och oförändrad värld; `skipQuarter` ⇒ dag ökar med 63.
- [ ] Step 2: FAIL ⇒ implementera (worker anropar `handleMessage` i tick-loop) ⇒ PASS.
- [ ] Step 3: Commit.

### Task 15: Sparning

**Files:** Create `src/save/saves.ts`, `tests/save/saves.test.ts`

**Interfaces:**
- Produces: `listSaves(): Promise<{slot:string; savedAt:string; day:number; mode:string}[]>`; `saveWorld(slot:string, w:World): Promise<void>`; `loadWorld(slot:string): Promise<World>`; `exportWorld(w:World): Blob`; `importWorld(file:Blob): Promise<World>` – kastar `Error('Sparfilen kunde inte läsas: …')` vid ogiltig JSON, saknad/annan `version` eller saknade fält.
- [ ] Step 1: Test (fake-indexeddb): spara/ladda ger identisk värld; tre slots listas; import av korrupt fil ⇒ fel med "Sparfilen kunde inte läsas", befintliga slots orörda (Review Focus 5); `version:0` ⇒ samma fel.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 16: Handelsterminal (Preact) och ordlista

**Files:** Create `src/ui/App.tsx`, `src/ui/NewGame.tsx`, `src/ui/Market.tsx` (screener), `src/ui/CompanyView.tsx` (graf, rapport, "Vem äger vad"), `src/ui/OrderForm.tsx`, `src/ui/Portfolio.tsx`, `src/ui/Takeover.tsx`, `src/ui/News.tsx` (flöde + rullande ticker), `src/ui/Explain.tsx`, `src/ui/TimeControls.tsx`, `src/ui/styles.css`, `src/data/glossary.ts`, `tests/ui/*.test.tsx`

**Interfaces:**
- Consumes: `EngineClient`, `WorldView`, `saves`
- Produces: `GLOSSARY: Record<string,{term:string; kort:string; lang:string}>` (≥60 begrepp: aktie, A/B-aktie, börsvärde, P/E, EV/EBIT, utdelning, direktavkastning, blankning, belåningsgrad, marginalsäkerhet, courtage, likviditet, spread, ISK, schablonskatt, AF-konto, kapitalvinst, flaggning, budplikt, tvångsinlösen, offentligt uppköpserbjudande, budpremie, vit riddare, greenmail, styrränta, inflation, konjunktur, First North, …); `<Explain term="budplikt"/>` visar `kort` vid hovring och `lang` vid klick.
- [ ] Step 1: Tester: `NewGame` ger `GameConfig` med valt läge, mål, startkapital (endast 10 M/100 M/1 mdr), AI-antal 0–4; `OrderForm` visar svensk felrad från `error`-svar och inaktiverar blankning på ISK; `Market` filtrerar på land, lista och bransch och sorterar på börsvärde; varje bolagsrad visar `dataQuality`; varje `GLOSSARY`-nyckel har icke-tomma `kort`/`lang`; startskärmen visar simuleringstexten ur Global Constraints.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Commit.

### Task 17: 3D-staden

**Files:** Create `src/scene/layout.ts`, `src/scene/City.ts`, `src/scene/animations.ts`, `tests/scene/layout.test.ts`

**Interfaces:**
- Consumes: `WorldView`, `SECTORS`
- Produces: `towerHeight(marketCapSEK:number): number` (logaritmisk, 1–120 enheter); `layoutCity(companies:{id:string; country:Country; sector:SectorId; marketCapSEK:number}[]): {id:string; x:number; z:number; w:number; h:number}[]` (fem stadsdelar, en per land, ordnade efter bransch); `class City{constructor(canvas:HTMLCanvasElement); update(view:WorldView):void; onSelect(cb:(companyId:string)=>void):void; dispose():void}`; animationer `playTakeover(id, color)` (kran + flagga), `playIpo(id)` (torn växer), `playBankruptcy(id)` (rivning), väder/ljus efter indexets 20-dagarstrend.
- [ ] Step 1: Test: `towerHeight` växande och inom 1–120; `layoutCity` ger inga överlappande rektanglar för alla bolag; samma indata ⇒ samma layout.
- [ ] Step 2: FAIL ⇒ implementera ⇒ PASS.
- [ ] Step 3: Klick på torn öppnar `CompanyView`; spelarens kontrollerade bolag i spelarfärg.
- [ ] Step 4: Commit.

### Task 18: Slutverifiering

- [ ] Step 1: `npx vitest run` ⇒ alla gröna.
- [ ] Step 2: `npm run build` ⇒ inga fel; `npm run preview` och öppna i den inbyggda webbläsaren.
- [ ] Step 3: Spela igenom: nytt spelläge (rikast10ar, 100 M, 2 AI) → köp i Large Cap på AF, blanka, belåna, skippa kvartal, se rapport och nyheter → passera 30 % röster i ett svenskt bolag ⇒ budplikt visas → lägg bud → AI kontrar → fullfölj → tvångsinlösen och flagga i 3D → spara, ladda om sidan, ladda → exportera/importera.
- [ ] Step 4: Kör nätverksfliken offline: inga nätanrop.
- [ ] Step 5: Commit "etapp 1 klar".
