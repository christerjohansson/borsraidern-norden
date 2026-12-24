# Börsraidern Norden – Etapp 2 (Koncerner och bolagsstyrning) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Spelaren kan styra bolag den kontrollerar (utdelning, återköp, FoU, marknadsföring, varsel, VD-byte, avyttring, lån, autopilot), bygga koncerner där bolag köper aktier och lägger bud, och äga via ett eget holdingbolag med svensk bolags- och 3:12-beskattning.

**Architecture:** Bygger vidare på v0.1-motorn. Ny modul `src/engine/corporate.ts` (styrelseåtgärder + autopilot) och `src/engine/holding.ts` (holdingbolag, 3:12, bolagsskatt på innehav). Bolagsstyrning påverkar fundamenta i `company.ts`. Koncernägande via `controllersOf(world)` som skickas till `voteShare`. Nytt UI: fliken Styrelserum och holdingpanel i Portfölj.

**Tech Stack:** oförändrad (Vite 8, TypeScript 7, Preact 11, Three.js, Vitest 5).

**Spec:** `docs/superpowers/specs/2026-12-24-borsraidern-design.md` §12 (och §9 punkt 2).

## Global Constraints
- Allt UI-språk på svenska; varje nytt begrepp får en `Explain`-förklaring och en ordlistepost.
- Styrelseåtgärder kräver att aktören kontrollerar bolaget (> 50 % av rösterna, direkt eller via koncern); annars svenskt felmeddelande.
- Bolagsskatt 20,6 % (Sverige) / landets `RULES[country].corporateTax` för bolagets egna vinster; näringsbetingade andelar = minst 10 % av rösterna.
- 3:12 (förenklat, 2026): 20 % upp till 322 400 kr/år, 50 % upp till 90 × 80 600 kr, därefter 30 %. Värden i `src/data/rules.ts` med källa.
- Aktiekapital för holdingbolag: 25 000 kr. Kovenant: nettoskuld/EBIT ≤ 4.
- Motorn förblir deterministisk; sparfiler från v0.1 (version 1) migreras till version 2 vid laddning.
- git flow: `feature/*` → `develop`, `release/0.2.0` → `main` med tagg `v0.2.0`. Conventional Commits.

## Review Focus
1. Återköp eller extrautdelning när bolaget saknar kassa ⇒ nekas med tydligt fel, aldrig negativ kassa eller fler makulerade aktier än fria aktier. (Task 4)
2. Budplikt via koncern: spelaren 20 % direkt + kontrollerat bolag 15 % ⇒ budplikt (35 %) i Sverige. (Task 5)
3. Kontrollerat bolag förlorar kontrollen (spelaren säljer under 50 %) ⇒ styrelseåtgärder nekas och autopilot tas över av marknaden. (Task 4)
4. Ladda en v0.1-sparfil ⇒ migreras utan fel, bolag får standardpolicy. (Task 8)
5. Bolagets investeringskonto ingår i bolagets värdering så att flytt av kassa inte sänker kursen. (Task 5)

---

### Task 1: Rättningar från granskningen
**Files:** Modify `src/engine/accounts.ts`, `src/data/rules.ts`, `src/engine/world.ts`, `src/engine/takeover.ts`; Test `tests/engine/etapp2-fixes.test.ts`
- [ ] Test: blankningsorder som skulle ge marginalkrav nekas (`/säkerhet/`); `iskTax(400_000, 0.001)` använder golvet 1,25 % ⇒ `100_000 × 0.0125 × 0.3 = 375`; `world.offers.length ≤ 200` efter 100 år (öppna bud behålls); AI som säljer in i bud och hamnar under 50 % ⇒ `controllerId` uppdateras; kontanter på AF ger ränta `max(0, styrränta − 0,01)/252` per dag.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit `fix(engine): …`.

### Task 2: Datamodell för bolagsstyrning och koncerner
**Files:** Modify `src/engine/types.ts`, `src/engine/company.ts`, `src/data/sectors.ts`; Create `src/engine/group.ts`; Test `tests/engine/group.test.ts`
**Interfaces (Produces):**
- `interface CompanyPolicy { payoutRatio: number; rdPct: number; marketingPct: number; autopilot: boolean }`
- `CompanyState` får `policy`, `ceo: { name: string; skill: number /*-1..1*/ }`, `rdStock: number`, `brandStock: number`, `restructuring: { marginGain: number; startsDay: number } | null`, `investAccountId: string | null`, `investValueLocal: number`.
- `Sector` får `baseRd`, `baseMarketing` (andel av omsättning).
- `AccountType = 'ISK' | 'AF' | 'HOLDING' | 'BOLAG'`; `Account` får `taxableYTD: number`.
- `controllersOf(w: World): Record<string, string>` – bolag-id → kontrollägare, upplöst genom kedjor (bolag som kontrolleras av bolag ⇒ slutlig ägare).
- `ultimateOwner(w, ownerId): string`.
- [ ] Test: `initCompany` ger policy = branschnormal, `rdStock` i jämvikt (`rdPct × revenue / RD_DECAY`); kedja p → bolag A → bolag B ⇒ `controllersOf` ger B → p; `ultimateOwner('company:B')` = p.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 3: Fundamenta påverkas av FoU, marknadsföring, VD och omstrukturering
**Files:** Modify `src/engine/company.ts`; Test `tests/engine/corporate-effects.test.ts`
**Values:** `RD_DECAY = 0.15`/år, `BRAND_DECAY = 0.5`/år. Tillväxttillägg = `0.6 × (rdStock/ttmRevenue − baseRd/RD_DECAY)×RD_DECAY + 0.4 × (brandStock/ttmRevenue − baseMarketing/BRAND_DECAY)×BRAND_DECAY` (årsbasis). Kostnad: `(rdPct − baseRd + marketingPct − baseMarketing) × omsättning` dras från EBIT. VD: målmarginal `+0,01 × skill`, tillväxt `+0,01 × skill`. Omstrukturering: `marginGain` läggs på målmarginalen från `startsDay`.
- [ ] Test (seed fast, 3 år, defensivt bolag): halverad FoU ⇒ högre EBIT år 1 men lägre omsättning år 3 än referens; dubblad marknadsföring ⇒ högre omsättning efter 1 år; VD skill +1 ⇒ högre marginal än skill −1 efter 1 år; omstrukturering höjer marginal efter `startsDay`.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 4: Styrelseåtgärder
**Files:** Create `src/engine/corporate.ts`; Modify `src/engine/types.ts` (Action), `src/engine/world.ts`; Test `tests/engine/corporate.test.ts`
**Interfaces:**
- `type CorpOp = { kind: 'dividendPolicy'; payoutRatio: number } | { kind: 'extraDividend'; perShare: number } | { kind: 'buyback'; amountLocal: number } | { kind: 'rdBudget'; pct: number } | { kind: 'marketingBudget'; pct: number } | { kind: 'costProgram'; size: 'liten' | 'stor' } | { kind: 'replaceCeo'; style: 'intern' | 'stjärna' } | { kind: 'divest'; share: number } | { kind: 'borrow'; amountLocal: number } | { kind: 'repay'; amountLocal: number } | { kind: 'autopilot'; on: boolean } | { kind: 'fundInvest'; amountLocal: number } | { kind: 'withdrawInvest'; amountLocal: number }`
- Action `{ type: 'corp'; actor: string; companyId: string; op: CorpOp }`
- `applyCorp(w, actor, companyId, op, rng): { world: World; error?: string }`
**Values:** budgetar 0–0,30; kostnadsprogram liten: kostnad 2 % av omsättning, +1,5 pe marginal efter 126 dagar; stor: 5 %, +4 pe, 15 % risk för fackkonflikt-händelse; VD intern: vederlag 0,2 % av omsättning (min 5 M), skill ~ N(0, 0,3); stjärna: 0,6 % (min 15 M), skill ~ N(0,3, 0,3); avyttring 10–50 %, likvid = andel × EBIT × branschens EV/EBIT × 0,9; återköp inom dagslikviditet, makulerar från största noterade aktieslaget; investeringskonto skapas vid första `fundInvest` (`BOLAG`, ägare `company:<id>`).
- [ ] Tester: åtgärd utan kontroll ⇒ `/kontrollerar inte/`; extrautdelning betalas pro rata till alla konton med innehav och sänker bolagets kassa med `perShare × aktier`; extrautdelning/återköp större än kassan ⇒ fel; återköp minskar antal aktier och höjer spelarens kapitalandel; kovenant: lån som ger nettoskuld/EBIT > 4 ⇒ fel; avyttring sänker omsättning och höjer kassa; VD-byte ändrar `ceo` och kostar vederlag; efter att spelaren säljer under 50 % ⇒ åtgärd nekas.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 5: Koncerner – bolag handlar och lägger bud
**Files:** Modify `src/engine/world.ts`, `src/engine/ownership.ts`, `src/engine/takeover.ts`, `src/engine/pricing.ts`; Test `tests/engine/group-trading.test.ts`
- `voteShare`/`capitalShare` anropas med `controllersOf(w)` överallt där regler kontrolleras; `afterTrade` för en `company:`-ägare utvärderar också den slutliga ägaren.
- `investValueLocal` uppdateras dagligen; `fairValuePerShare` lägger till `investValueLocal / aktier`.
- [ ] Tester: spelaren 20 % direkt + kontrollerat bolag 15 % i SE-bolag ⇒ budplikt för spelaren; bolagskonto kan lägga bud (`bidder = 'company:<id>'`) och vid fullföljt bud blir målet kontrollerat av bolaget och `controllersOf` ger spelaren; `fundInvest` ändrar inte `fairValuePerShare` mer än 1 %.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 6: Holdingbolag och beskattning
**Files:** Create `src/engine/holding.ts`; Modify `src/data/rules.ts`, `src/engine/world.ts`, `src/engine/accounts.ts`; Test `tests/engine/holding.test.ts`
**Interfaces:** Actions `{ type: 'foundHolding'; name: string }`, `{ type: 'holdingContribution'; amountSEK: number }`, `{ type: 'holdingDividend'; amountSEK: number }`; `dividendTax312(amountSEK: number, alreadyThisYear: number): number`; `corporateInvestTax(acc, w): number`.
- [ ] Tester: grunda holding kostar 25 000 kr och skapar konto `HOLDING` (bara ett per spelare); `dividendTax312(322_400, 0) = 64_480`; `dividendTax312(500_000, 0) = 64_480 + 177_600 × 0,5`; tillskott är skattefritt; realiserad vinst på post med < 10 % röster beskattas 20,6 % vid årsskiftet, ≥ 10 % skattefritt; holdingens innehav räknas som spelarens för flaggning.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 7: Autopilot och AI-styrda bolag
**Files:** Modify `src/engine/corporate.ts`, `src/engine/world.ts`; Test `tests/engine/autopilot.test.ts`
**Interfaces:** `autopilotDecisions(c: CompanyState, m: MacroState): CorpOp[]` (körs varje kvartal för bolag med `policy.autopilot` eller AI-kontrollägare).
- [ ] Tester: nettoskuld/EBIT > 4 ⇒ sänkt utdelningsandel; marginal 3 pe under målmarginal ⇒ litet kostnadsprogram (högst ett per år); budgetar dras mot branschnormal; ingen åtgärd för bolag utan kontrollägare.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 8: Protokoll, sparversion 2 och vy
**Files:** Modify `src/worker/protocol.ts`, `src/save/validate.ts`, `src/engine/types.ts` (`version: 1 | 2`); Create `src/save/migrate.ts`; Test `tests/worker/etapp2-protocol.test.ts`
- `WorldView` får `boardroom: { companyId; name; currency; policy; ceo; revenue; ebit; margin; netDebt; cash; rdPct; marketingPct; baseRd; baseMarketing; covenantRoom; investValueLocal; restructuring }[]` för bolag spelaren kontrollerar, samt `myAccounts` inkl. `HOLDING` och `BOLAG`-konton i kontrollerade bolag (med `label`).
- `migrateWorld(w): World` v1 → v2 (standardpolicy, ceo, stocks, nya kontofält).
- [ ] Tester: v1-värld laddas och får `version: 2`; boardroom listar bara kontrollerade bolag; `corp`-action via `handleMessage` returnerar snapshot eller svenskt fel.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 9: Gränssnitt – Styrelserum, holding och koncernkonton
**Files:** Create `src/ui/Boardroom.tsx`; Modify `src/ui/App.tsx`, `src/ui/Portfolio.tsx`, `src/ui/OrderForm.tsx`, `src/ui/CompanyView.tsx`, `src/data/glossary.ts`, `src/ui/styles.css`; Test `tests/ui/boardroom.test.tsx`
- Flik *Styrelserum* (visas när spelaren kontrollerar minst ett bolag): välj bolag, nyckeltal, reglage för utdelningsandel/FoU/marknadsföring med förhandsvisning av EBIT-effekt, knappar för övriga åtgärder, autopilot.
- Portfölj: panel *Holdingbolag* (grunda, tillskott, utdelning med skatteförhandsvisning).
- Order- och budformulär: välj konto/budgivare bland egna, holding och kontrollerade bolags investeringskonton.
- Ordlista: minst 15 nya begrepp (FoU, marknadsföringsbudget, utdelningsandel, extrautdelning, återköp, kostnadsprogram, LAS, avgångsvederlag, avyttring, kovenant, koncern, holdingbolag, aktieägartillskott, näringsbetingade andelar, 3:12-reglerna, gränsbelopp, autopilot).
- [ ] Tester: fliken saknas utan kontrollerade bolag; reglage skickar `corp`/`rdBudget` med valt värde; holdingpanel visar skatt 64 480 kr för 322 400 kr utdelning; ordlistan ≥ 80 begrepp.
- [ ] FAIL ⇒ implementera ⇒ PASS ⇒ commit.

### Task 10: Dokumentation, bilder och release
- [ ] README (funktioner, styrelserum, färdplan), HANDBOK (nytt kapitel *Styr ditt bolag* + *Holdingbolag och koncerner*), CHANGELOG 0.2.0, nya skärmbilder.
- [ ] `npx vitest run` gröna, `npm run build` ok, genomspelning i webbläsare: ta över bolag → styrelserum → ändra FoU, extrautdelning, byt VD → grunda holding → holding köper aktier → utdelning till dig.
- [ ] Fristående granskning av hela grenen, rätta Critical/Important.
- [ ] `release/0.2.0` → `main`, tagg `v0.2.0`, tillbaka till `develop`.
