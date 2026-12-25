# Etapp 4 – Instrument och banker (v0.4.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lägga till optioner, obligationer/konvertibler, terminer, fonder/ETF och styrning av banker och försäkringsbolag i Börsraidern Norden, med UI, ordlista och handbok, och släppa v0.4.0.

**Architecture:** Alla instrument modelleras i motorn (`src/engine/instruments/`) som rena, deterministiska funktioner. Instrumentserier (optioner, terminer, statsobligationer) härleds från dag och marknadsdata och lagras inte; bara positioner, emitterade bolagsobligationer, fonder och bankböcker lagras i `World` (version 3, med migrering). Positioner i instrument ligger i `Account.derivs` bredvid aktiepositionerna. Värdering, marginal och skatt hakar in i befintliga `portfolioValueSEK`, `marginStatus`, `forceLiquidate` och `yearEndTax`.

**Tech Stack:** TypeScript 7 strict, Preact 11, Vitest 5 (jsdom för UI), Vite 8. Inga nya beroenden.

**Spec:** `docs/superpowers/specs/2026-12-24-borsraidern-design.md` §13 (instrument), §5.5, §5.3, §9.

## Global Constraints

- Git flow: arbete på `feature/instrument` från `develop`; release `release/0.4.0` → `main`, tagg `v0.4.0`, tillbaka till `develop`. Conventional Commits på svenska (`feat(engine): …`, `feat(ui): …`, `test: …`, `docs: …`). Identitet: Christer Johansson <christer.johansson@stenungsund.nu>.
- Deterministiskt: all slump via `Rng` från `src/engine/rng.ts`; samma seed ger samma värld.
- Allt UI på svenska. Inga nätverksanrop. Inga nya npm-beroenden.
- Optioner: kontrakt 100 aktier; lösen tredje fredagen i månaden enligt `gameDate` (`src/media/calendar.ts`); löptider 1, 3, 6, 12 månader; lösenpriser i steg runt kurs, ±30 %; aktieoptioner fysisk leverans, indexoption kontant; europeisk Black–Scholes med utdelningsavkastning; ränta = landets `policyRate`.
- Utfärdade optioner och terminer bara på AF. Säkerhet för utfärdad option: 20 % av underliggande värde + optionens marknadsvärde. Initial marginal terminer: 10 % (index, valuta), 15 % (råvaror).
- Obligationer: ränta = styrränta + löptidspremie (0,1 %/år, max 1,5 %) + kreditspread; högavkastande när spread > 4 %; årlig kupong; återvinning 40 % vid konkurs; kovenant nettoskuld ≤ 4 × EBIT gäller även obligationsfinansiering.
- Fonder: avgift 0,2–1,5 %/år; hävstångs-ETF ×3 med daglig ombalansering; egen fond högst 10 % av ett bolag.
- Banker: kärnprimärkapital ≥ 10 % av riskvägda tillgångar, annars utdelningsförbud.
- Skatt: AF 30 % på vinst, ränta och utdelning från instrument; ISK schablon på instrumentens värde.
- Optioner ger inga röster och räknas inte mot budplikt.
- Vitest: `maxWorkers 2`; hela sviten och `tsc` och `npm run build` ska vara gröna efter varje task.

## Review Focus

1. Förfall och lösen på en dag då underliggande bolag är avnoterat eller i konkurs → optionen avräknas mot sista kurs (eller 0) utan krasch eller NaN.
2. Marginalkrav när utfärdade optioner och terminer rör sig kraftigt över natten → tvångsstängning före aktieförsäljning, kontot får aldrig `NaN` och negativ kassa täcks av lån.
3. Sparfil version 2 laddas → migreras till version 3 med tomma `derivs`, `bonds`, `funds`, bankböcker; ingen förlust av befintliga positioner.
4. Bank med negativt eget kapital efter kreditförluster → bankens bolag får kraftigt kursfall och kan gå i konkurs via befintlig konkurslogik; spelarens lån i banken flyttas inte bort.
5. Hävstångs-ETF i lång sidledes marknad → värdet urholkas men blir aldrig negativt (golv 0,01 × startvärde, då "stängs" fonden och löses in).

---

### Task 1: Datamodell, version 3 och migrering

**Files:**
- Create: `src/engine/instruments/types.ts`
- Modify: `src/engine/types.ts`, `src/engine/world.ts` (createWorld), `src/save/migrate.ts`, `src/save/validate.ts`
- Test: `tests/engine/instruments-model.test.ts`

**Interfaces:**
- Produces:
  - `type InstrumentKind = 'option' | 'future' | 'bond' | 'fund'`
  - `interface DerivPosition { key: string; kind: InstrumentKind; qty: number; avgCost: number /* SEK per enhet */ }` (negativ `qty` = utfärdad/kort)
  - Nyckelformat: option `OPT:<underlying>:<C|P>:<strike>:<expiryDay>` (underlying = companyId eller `IDX`); termin `FUT:<underlying>:<expiryDay>` (underlying `IDX`, `OIL`, `GOLD`, `COPPER`, `EL`, `SALMON`, `EUR`, `NOK`, `DKK`, `USD`); obligation `BND:<bondId>`; fond `FND:<fundId>`.
  - `interface BondIssue { id: string; issuer: string /* 'GOV-SE'…, 'BOST-SE' eller companyId */; currency: Currency; coupon: number; issueDay: number; maturityDay: number; faceSEK: number /* nominellt per enhet = 1000 */; outstanding: number; convertPrice?: number /* konvertibel: aktiekurs i bolagets valuta */ }`
  - `interface Fund { id: string; name: string; kind: 'index' | 'sektor' | 'ranta' | 'bull3' | 'bear3' | 'egen'; country?: Country; sector?: SectorId; fee: number; navSEK: number; units: number; managerId?: string; holdings: { companyId: string; qty: number }[]; cashSEK: number; perfFee?: number }`
  - `interface BankBook { cash: number; govBonds: number; mortgages: number; consumer: number; corporate: number; highYield: number; deposits: number; lendingMargin: number /* över styrränta */; allocation: { mortgages: number; consumer: number; corporate: number; highYield: number; govBonds: number } }` (belopp i bolagets valuta, miljoner som `ebit`)
  - `Account.derivs: DerivPosition[]`; `World.version: 1 | 2 | 3`; `World.bonds: BondIssue[]`; `World.funds: Fund[]`; `CompanyState.bank?: BankBook` (bara sektor `bank` och `forsakring`); `MacroState.commodities.salmon: number` (NOK/kg, start 85); `MacroState.usdSEK: number` (start 10,5; används för olja, guld och USD-terminer – `Currency` ändras inte).
- Consumes: `createWorld`, `migrateWorld`, `validateWorld` från etapp 1–2.

- [ ] **Step 1: Write the failing tests** — `createWorld(...)` ger `version === 3`, `accounts.every(a => Array.isArray(a.derivs))`, `bonds` innehåller statsobligationer för alla fem länder med löptider 2, 5, 10 år och svenska bostadsobligationer, `funds` innehåller minst indexfond Norden, en per land, räntefond, `bull3` och `bear3`, varje bank/försäkringsbolag har `bank` med `deposits > 0`; `migrateWorld(v2)` ger version 3 och behåller `accounts[0].positions`; `validateWorld` accepterar version 3 och avvisar `derivs` som inte är en lista.
- [ ] **Step 2: Run** `npx vitest run tests/engine/instruments-model.test.ts` — Expected: FAIL (`derivs` saknas).
- [ ] **Step 3: Implement** typerna, `createWorld` (bygger statsobligationer, bostadsobligationer, fonder och bankböcker från bolagens `netDebt`/`ebit`), migrering v1→v2→v3 och validering.
- [ ] **Step 4: Run** hela sviten + `npx tsc --noEmit -p .` — Expected: grönt.
- [ ] **Step 5: Commit** `feat(engine): datamodell för instrument och sparfil version 3`

### Task 2: Optioner – prissättning och serier

**Files:**
- Create: `src/engine/instruments/options.ts`
- Test: `tests/engine/options.test.ts`

**Interfaces:**
- Produces:
  - `normCdf(x: number): number`
  - `blackScholes(p: { S: number; K: number; t: number /* år */; r: number; q: number; sigma: number; call: boolean }): { price: number; delta: number; gamma: number; theta: number /* per dag */; vega: number /* per 1 %-enhet */ }`
  - `optionUnderlyings(w: World): string[]` (Large Cap + 30 största Mid Cap noterade + `'IDX'`)
  - `expiries(day: number): number[]` (dagindex för tredje fredagen 1, 3, 6, 12 månader fram, via `gameDate`)
  - `strikes(spot: number): number[]` (9 lösenpriser, ±30 %, avrundade till "snygga" steg)
  - `parseOptionKey(key: string): { underlying: string; call: boolean; strike: number; expiryDay: number } | null`
  - `optionValueSEK(w: World, key: string): number` (per aktie, i SEK; 0 efter förfall)
  - `historicalVol(c: CompanyState): number` (årlig, från prishistorik; golv 0,15, tak 1,2)

- [ ] **Step 1: Write the failing tests** — `blackScholes({S:100,K:100,t:1,r:0.02,q:0,sigma:0.2,call:true}).price` ≈ 8.92 (±0.02); put via put-call-paritet `C − P = S·e^(−qt) − K·e^(−rt)` inom 1e-6; delta call ∈ (0,1), put ∈ (−1,0); `t→0` ger inre värde; `expiries(0)` ger fyra växande dagar där `gameDate(d)` är en fredag dag 15–21; `strikes(183)` har 9 värden och mittvärdet nära 183; `parseOptionKey('OPT:se-volv:C:200:57')` ger rätt fält och `parseOptionKey('x')` ger `null`.
- [ ] **Step 2: Run** testet — Expected: FAIL (modulen saknas).
- [ ] **Step 3: Implement.** `normCdf` med Abramowitz–Stegun 7.1.26. Utdelningsavkastning `q = dividendPerShare / price`. Index: spot = NORDENINDEX-nivå, `sigma` från indexHistory.
- [ ] **Step 4: Run** testet och hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): Black–Scholes och optionsserier`

### Task 3: Optioner – handel, säkerhet, lösen och skatt

**Files:**
- Create: `src/engine/instruments/trading.ts`
- Modify: `src/engine/types.ts` (Action), `src/engine/world.ts` (applyAction, stepDay), `src/engine/accounts.ts` (portfolioValueSEK, marginStatus, forceLiquidate, yearEndTax)
- Test: `tests/engine/option-trading.test.ts`

**Interfaces:**
- Consumes: `optionValueSEK`, `parseOptionKey` (Task 2), `DerivPosition` (Task 1).
- Produces:
  - Action `{ type: 'deriv'; accountId: string; key: string; qty: number /* kontrakt, negativt = sälj/utfärda */ }`
  - `tradeDeriv(w: World, accountId: string, key: string, qty: number): { world: World; error?: string }` — gemensam för option, termin, obligation, fond; spread 1 % (optioner 3 %, minst 0,05 kr)
  - `derivMarketValueSEK(w: World, acc: Account): number`
  - `derivMarginSEK(w: World, acc: Account): number` (krav för korta optioner och terminer)
  - `settleExpiries(w: World): World` — anropas i `stepDay`; fysisk leverans: call i pengarna → köp 100 aktier/kontrakt till lösen via befintlig positionslogik (för utfärdaren: leverera/blanka); index kontant
- Fel på svenska: `'Optioner kan bara utfärdas på AF-konto'`, `'Säkerheten räcker inte'`, `'Serien finns inte'`.

- [ ] **Step 1: Write the failing tests** — köp 10 call på AF minskar kassan med ~10·100·pris·1,03; ISK kan köpa men `qty < 0` på ISK ger felet ovan; utfärda med för liten kassa ger `'Säkerheten räcker inte'`; spola fram till förfall: call i pengarna ger 1000 aktier i underliggande och kassan minskar med lösen·1000; utanför pengarna försvinner positionen; indexoption avräknas kontant; vinst vid stängning ökar `realizedGainsYTD`; ett bolag i konkurs före förfall → callen värderas 0 och putten till lösenpriset, inga `NaN`; marginalkrav stänger korta optioner före aktieförsäljning.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; `forceLiquidate` stänger först korta derivat, sedan aktier.
- [ ] **Step 4: Run** testet och hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): handel, säkerhet och lösen för optioner`

### Task 4: Obligationer och konvertibler

**Files:**
- Create: `src/engine/instruments/bonds.ts`
- Modify: `src/engine/world.ts` (kuponger, förfall, konkurs), `src/engine/corporate.ts` (CorpOp `issueBond`)
- Test: `tests/engine/bonds.test.ts`

**Interfaces:**
- Produces:
  - `creditSpread(c: CompanyState): number` (0,005 + 0,02·max(0, nettoskuld/EBIT − 1); sektorpåslag; EBIT ≤ 0 → 0,10)
  - `bondYield(w: World, b: BondIssue): number`
  - `bondPriceSEK(w: World, b: BondIssue): number` (per enhet, nominellt 1000; konvertibel = max(obligation, konverteringsvärde) + tidsvärde via `blackScholes`)
  - `yieldCurve(w: World, country: Country): { years: number; y: number }[]` (2, 5, 10 år)
  - `isHighYield(w: World, b: BondIssue): boolean`
  - CorpOp `{ op: 'issueBond'; amountSEK: number; years: 3 | 5 | 7; convertible: boolean }` — kassan ökar, `netDebt` ökar; nekas om nettoskuld efter emission > 4 × EBIT (`'Kovenanten bryts'`)
  - I `stepDay`: årlig kupong till innehavare (skattepliktig på AF), förfall betalar nominellt, konkurs betalar 40 %.

- [ ] **Step 1: Write the failing tests** — pris faller när styrräntan höjs; spread högre för bolag med nettoskuld/EBIT 4 än 1; `yieldCurve` stigande vid normal räntemiljö; köp och kupong på AF ökar `taxableYTD`/`realizedGainsYTD` korrekt; konkurs ger 400 per enhet; emission som bryter kovenanten avvisas; konvertibelns pris ≥ ren obligation och ≥ konverteringsvärde.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** testet och hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): obligationer, konvertibler och bolagsemission`

### Task 5: Terminer

**Files:**
- Create: `src/engine/instruments/futures.ts`
- Modify: `src/engine/macro.ts` (`salmon`, `USD` slumpvandring), `src/engine/world.ts` (daglig avräkning)
- Test: `tests/engine/futures.test.ts`

**Interfaces:**
- Produces:
  - `FUTURE_UNDERLYINGS: { id: string; namn: string; marginal: number; multiplier: number }[]` (IDX ×100, OIL ×100 fat, GOLD ×10 oz, COPPER ×1 t, EL ×100 MWh, SALMON ×1000 kg, EUR/NOK/DKK/USD ×100 000)
  - `futureExpiries(day: number): number[]` (tredje fredagen i mars, juni, september, december; två närmaste)
  - `spotSEK(w: World, underlying: string): number`
  - `futurePriceSEK(w: World, key: string): number` (cost of carry, `r` = svensk styrränta, `y` = 0 utom index (utdelningsavkastning) och valuta (utländsk styrränta))
  - `markToMarket(w: World): World` — daglig vinst/förlust mot AF-kontots kassa; `avgCost` sätts till dagens pris; förfall kontantavräknas
  - CorpOp `{ op: 'hedge'; share: number /* 0..1 av råvaru-/valutaexponering */ }` minskar resultatsvängning i `company.ts` proportionellt

- [ ] **Step 1: Write the failing tests** — terminspris > spot när `r > y`; lång position vinner när spot stiger och kassan ändras samma dag; initial marginal dras/reserveras; förfall avräknar och tar bort positionen; ISK nekas; `hedge 1` halverar EBIT-variansen över 200 simulerade dagar för ett oljebolag jämfört med `hedge 0`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** testet och hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): index-, råvaru- och valutaterminer`

### Task 6: Fonder och ETF, egen fond

**Files:**
- Create: `src/engine/instruments/funds.ts`
- Modify: `src/engine/world.ts` (daglig NAV), `src/engine/types.ts` (Action)
- Test: `tests/engine/funds.test.ts`

**Interfaces:**
- Produces:
  - `navPerUnitSEK(w: World, f: Fund): number`
  - `stepFunds(w: World): World` — NAV efter innehav; avgift dras dagligen (`fee/252`); `bull3`/`bear3` = ±3 × indexets dagsavkastning, golv 1 % av startvärdet (då stängs fonden och löses in till NAV)
  - Action `{ type: 'startFund'; name: string; seedSEK: number }` och `{ type: 'fundTrade'; fundId: string; companyId: string; cls: string; qty: number }` (egen fond handlar aktier; nekas om innehavet > 10 % av bolaget: `'En fond får äga högst 10 % av ett bolag'`)
  - Sparflöden till egen fond: inflöde ∝ avkastning mot index senaste året; prestationsarvode 20 % av överavkastning, betalas vid årsskifte till förvaltarens AF-konto
  - Fondandelar handlas med `tradeDeriv` (`FND:<id>`), ISK och AF

- [ ] **Step 1: Write the failing tests** — indexfondens NAV följer NORDENINDEX inom 0,5 % efter 100 dagar minus avgift; `bull3` stiger ~3× indexets dagsrörelse; 500 dagar sidledes slump → `bull3` < start, aldrig ≤ 0; egen fond nekas över 10 %; positiv överavkastning ger inflöde och prestationsarvode.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** testet och hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): fonder, hävstångs-ETF och egen fond`

### Task 7: Banker och försäkringsbolag

**Files:**
- Create: `src/engine/instruments/banks.ts`
- Modify: `src/engine/company.ts` (bankens EBIT från boken), `src/engine/corporate.ts` (CorpOp `bankPolicy`, `bankLoanPolicy`), `src/engine/events.ts` (skadehändelser), `src/engine/accounts.ts` (spelarens låneränta från långivande bank)
- Test: `tests/engine/banks.test.ts`

**Interfaces:**
- Produces:
  - `riskWeighted(b: BankBook): number` (vikter: gov 0, bolån 0,25, konsument 0,75, företag 1, högrisk 1,5)
  - `coreTier1(b: BankBook, equity: number): number`
  - `stepBank(c: CompanyState, m: MacroState, rng: Rng): CompanyState` — kvartalsvis räntenetto = utlåning × (styrränta + marginal) − inlåning × styrränta·0,6; kreditförluster per kategori × konjunktur; försäkring: premier − skador (händelser) + placeringsavkastning
  - CorpOp `{ op: 'bankPolicy'; allocation: BankBook['allocation']; lendingMargin: number }` (summa 1, marginal 0,005–0,06)
  - CorpOp `{ op: 'bankLoanPolicy'; ownerId: string; action: 'vägra' | 'säg_upp' }` — motspelare med lån i banken måste lösa lånet inom 63 dagar (annars tvångsförsäljning)
  - Utdelningsförbud när `coreTier1 < 0,10` (befintlig utdelningslogik respekterar det; nyhet i Börsposten "Finansinspektionen stoppar utdelning i …")
  - `Account.lenderId?: string` — varje kontos lån tillhör en bank (default den största i landet); räntan = bankens styrränta + marginal

- [ ] **Step 1: Write the failing tests** — högre andel högrisk ger högre räntenetto i högkonjunktur och större förlust i lågkonjunktur; kapitalkrav under 10 % stoppar utdelning; försäkringsbolag får negativt kvartalsresultat vid stormhändelse; `bankLoanPolicy säg_upp` mot AI ger tvångsförsäljning efter 63 dagar om lånet inte lösts; negativt eget kapital leder till konkurs via befintlig logik; allokering som inte summerar till 1 nekas.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** testet och hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): styrning av banker och försäkringsbolag`

### Task 8: AI, nyheter och realism

**Files:**
- Modify: `src/engine/ai.ts`, `src/media/frontpage.ts`, `src/data/events.json`
- Test: `tests/engine/instruments-ai.test.ts`, utöka `tests/engine/sanity.test.ts`

**Interfaces:**
- Consumes: Task 2–7.
- Produces: raider köper köpoptioner (≤ 2 % av sin förmögenhet) i bolag den planerar bud på; försiktig AI köper skyddande säljoptioner när sentiment < −0,3; AI-bank sköts av autopilot; nyheter: "Rekordstor optionsaffär i …", "Kreditbetyget sänks för …", "Räntan på tioåringen stiger till …".

- [ ] **Step 1: Write the failing tests** — efter 2 simulerade år har minst en AI en optionsposition; 10-årssimulering med instrument: inga `NaN`, inga negativa kassor utan lån, bull3 > 0, index ×1,4–2,4, konkurser < 4 %.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** testet och hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): AI och nyheter för instrument`

### Task 9: Worker och gränssnitt

**Files:**
- Modify: `src/worker/protocol.ts` (WorldView: optionskedja för valt bolag, terminer, obligationer, fonder, bankbok, `derivs` per konto), `src/ui/App.tsx` (flikar *Derivat*, *Räntor*, *Fonder*)
- Create: `src/ui/Derivat.tsx` (kedja, greker, strategier, vinst/förlustdiagram i SVG), `src/ui/Rantor.tsx` (avkastningskurva, obligationslista, köp), `src/ui/Fonder.tsx` (fondlista, köp/sälj, starta egen fond, egen fonds innehav), `src/ui/BankPanel.tsx` (i Styrelserum när bolaget är bank/försäkring), utöka `src/ui/Portfolio.tsx` (instrumentpositioner, marginal)
- Test: `tests/ui/instruments.test.tsx`

**Interfaces:**
- Produces: `strategyLegs(name: 'covered_call' | 'protective_put' | 'straddle' | 'strangle' | 'bull_spread' | 'bear_spread' | 'butterfly' | 'calendar', spot: number, expiries: number[], strikes: number[]): { key: string; qty: number }[]` i `src/ui/Derivat.tsx` (ren funktion, exporteras); `payoffAt(legs, prices: number[])`.
- Worker skickar optionskedjan bara för valt underliggande (prestanda).

- [ ] **Step 1: Write the failing tests** — `strategyLegs('straddle', …)` ger en call och en put med samma lösen och förfall; `payoffAt` för bull spread är begränsad uppåt och nedåt; fliken *Derivat* visar kedjan för valt bolag och köp skickar action `deriv`; *Räntor* visar tre punkter per land; *Fonder* kan starta egen fond; BankPanel visar kärnprimärkapital och nekar allokering ≠ 100 %.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** i samma stil som befintliga flikar (`styles.css`).
- [ ] **Step 4: Run** testet, hela sviten, `tsc`, `npm run build`, och en visuell kontroll i webbläsaren (Playwright-skärmbilder av de tre flikarna och BankPanel) — Expected: grönt, inga konsolfel.
- [ ] **Step 5: Commit** `feat(ui): flikar för derivat, räntor och fonder samt bankpanel`

### Task 10: Rättningar från tidigare granskningar

**Files:**
- Modify: `src/engine/world.ts`, `src/engine/corporate.ts`, `src/engine/takeover.ts`, `src/ui/Boardroom.tsx`, `src/worker/protocol.ts`, `src/ui/LowerThird.tsx`, `src/ui/CityMapView.tsx`
- Test: `tests/engine/etapp4-fixes.test.ts`, utöka `tests/ui/borsposten.test.tsx`

- [ ] **Step 1: Write the failing tests** — `naring` behålls när en näringsbetingad post handlas; återköp anropar `afterTrade` (kontroll räknas om); tvångsinlösen räknar koncerninnehav mot 90 %; Boardroom-reglage visar nya värden efter autopilot; `WorldView.indexChange1d` används för NORDENINDEX; infokort för konkursat bolag visar "Konkurs"; tom stad visar "Inga bolag här ännu".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** hela sviten — Expected: PASS.
- [ ] **Step 5: Commit** `fix: rättningar från granskningarna av v0.2 och v0.3`

### Task 11: Ordlista, handbok, README, ändringslogg och release

**Files:**
- Modify: `src/data/glossary.ts` (≥ 50 nya begrepp), `docs/HANDBOK.md` (kapitlen Optioner, Obligationer, Terminer, Fonder, Banker), `README.md` (funktioner, skärmbilder, testantal, färdplan: v0.4 ✅, v0.5 kapitalmarknad och etik), `CHANGELOG.md` (0.4.0), `package.json` (0.4.0), `docs/images/*.png` (derivat, rantor, fonder, bank)
- Test: `tests/data/glossary.test.ts` (antal ≥ 137, alla begrepp har `kort` och `lang`)

- [ ] **Step 1: Write the failing test** för ordlistans antal.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** texterna och ta skärmbilderna.
- [ ] **Step 4: Run** hela sviten, `tsc`, `npm run build` — Expected: grönt.
- [ ] **Step 5: Commit** `docs: ordlista, handbok och README för instrument och banker`

## Final

- Fristående granskning av hela grenen (feature-dev:code-reviewer på mest kapabla modell) med Review Focus ovan; Critical/Important rättas med RED→GREEN-test; Minor loggas.
- Git flow: `feature/instrument` → `develop` → `release/0.4.0` → `main` + tagg `v0.4.0` → `develop`; radera release-grenen och `.superpowers`.
- Uppdatera spec §9 (v0.4 klar).
