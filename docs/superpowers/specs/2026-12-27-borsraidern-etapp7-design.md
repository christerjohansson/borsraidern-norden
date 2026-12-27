# Börsraidern Norden v0.7 "Fastigheter och räntor" – design

Datum: 2026-12-27. Bygger på idédokumentet "Börsraidern Norden – idéer till nästa version" och färdplanen i README.

## Syfte

v0.6 gav spelet historia och tillsyn. v0.7 ger det räntor som spelaren kan läsa av och agera på. Den största luckan mot Wall Street Raider är fastigheter, räntederivat och smutsiga knep. Pedagogiskt ska spelaren förstå hur styrräntan sprider sig till bostadspriser, fastighetsbolag, banker och obligationer. Spelaren ska också se varför belåningsgrad, räntetäckningsgrad och förfallostruktur avgör vem som klarar en räntechock.

## Mål

1. **Riksbanken som aktör.** Styrräntan ändras bara på beslutsdagar, åtta gånger per år, i steg om 0,25 procentenheter. Banken publicerar en räntebana. Marknaden prisar in banan, och ett överraskande beslut flyttar börsen. Andra länders centralbanker fungerar på samma sätt: ECB för Finland, Nationalbanken, Norges Bank och Seðlabanki.
2. **Fastighetsbolag på riktigt.** Bolag i branschen fastighet får en fastighetsbok med följande delar:
   - fastighetsvärde, driftnetto och avkastningskrav
   - belåningsgrad (LTV), räntetäckningsgrad (ICR) och kovenanter
   - förfallostruktur för skulden och andel bunden ränta

   Fastighetsvärdet följer avkastningskravet, som följer räntorna. Kontrollägaren kan sälja eller köpa fastigheter och binda räntan.
3. **Bostadspriser och bankernas bolånebok.** Varje land får ett bostadsprisindex som drivs av räntor och tillväxt. När bostadspriserna faller ökar bankernas kreditförluster på bolån, och spreaden på bostadsobligationer stiger.
4. **Ränteswappar.** Spelaren kan handla swappar som betalar fast och tar emot rörlig ränta, eller tvärtom. Swappen marknadsvärderas och betalar netto varje kvartal. Bolag kan binda en andel av sin skuld med en swap genom styrelsebeslut.
5. **Konvertibler fullt ut.** Den som äger konvertibler kan konvertera dem till aktier. Vid förfall konverteras de automatiskt om det lönar sig, och bolagets aktier späds ut.
6. **Optionsstrategier med ett klick.** Strategibyggaren har åtta strategier:
   - köpspread och säljspread
   - straddle och strangle
   - butterfly och condor
   - täckt köpoption och skyddande säljoption

   Alla ben läggs i samma affär, så att antingen alla eller inga genomförs. Ett diagram visar vinst och förlust vid förfall.
7. **Smutsiga knep.** Spelaren har tre knep:
   - **Sprida rykten.** Risken att åka fast är marknadsmanipulation, prövad av Finansinspektionen.
   - **Trakasserande stämning.** En domstol prövar målet efter ett halvår.
   - **Publicera en blankningsrapport.** Kräver att spelaren blankar aktien. Är rapporten sann faller aktien. Är den vilseledande går kursen tillbaka och Finansinspektionen reagerar.

   Alla tre knepen påverkar karman och tillsynsmätaren.
8. **Rapportdagar.** Kvartalsrapporterna sprids ut över rapportsäsongens första 15 börsdagar. Marknadens förväntan (konsensus) publiceras när kvartalet börjar. På rapportdagen öppnar aktien med ett kursgap som beror på utfallet mot konsensus. En rapportkalender visar de kommande rapporterna.
9. **Sammanläggning av aktier.** Ett bolag vars kurs legat under pennyaktiegränsen (1 kr, 1 NOK, 1 DKK, 0,10 EUR eller 1 ISK) i 21 börsdagar lägger samman sina aktier, 1:10 eller 1:100. Kursen hamnar då över 1 kr. Innehav, snittkurser, historik, kurslarm och bud räknas om. Optioner på aktien löses in kontant till sitt marknadsvärde innan sammanläggningen.

## Utanför v0.7 (icke-mål)

- Spelaren tar inte egna bolån. Bolånen är bankernas affär och syns i bankernas balansräkningar.
- AI-spelarna använder inte smutsiga knep. Det kan komma senare.
- Inga nya historiska kedjor. Befintliga kedjor som höjer räntan räknas som extra räntebesked och slår igenom direkt.
- Varken flerspelarläge, klassrum eller moddar ingår. De hör till v0.8.

## Det som får inte hända (anti-mål)

- Gamla sparfiler får inte gå sönder. Världsversion 6 migreras från version 5.
- Huvudslumpströmmen i stepDay får inte ändras för befintliga händelser. Nya moduler använder egna strömmar, `createRng((day*K + hash)>>>0)`.
- En räntechock får inte döda alla fastighetsbolag samtidigt. Realismtestet över tio år ska fortsätta att gå igenom, med rimliga konkursnivåer.
- En strategi med flera ben får aldrig bli halvgenomförd.

## Regler och värden

| Område | Värde |
|---|---|
| Beslutsdagar | Dag i året: 21, 52, 84, 115, 147, 178, 210, 241. Övriga centralbanker ligger 0–3 dagar förskjutna. |
| Räntesteg | 0,25 procentenheter. Steget blir 0,50 om skuggräntan avviker mer än 0,75 procentenheter. |
| Räntebana | Prognos för de fyra kommande besluten, avrundad till 0,25. |
| Marknadsreaktion på överraskning s (beslut minus förväntan) | Fastighet och bygg: kursdrift −3·s. Bank: +1·s. Övriga: −1,5·s. Sentiment: −2·s. |
| Avkastningskrav | Hälften av styrräntan + löptidspremie + 2,5 procentenheter + bolagets påslag. Rör sig 2 % per dag mot målet. |
| Kovenanter | LTV ≤ 65 %, ICR ≥ 1,5. Brott ger en nyhet och högre kreditspread. Efter två kvartal tvingas bolaget sälja 10 % av fastigheterna till 15 % rabatt. |
| Refinansiering | Den förfallande tranchen refinansieras till statsränta + kreditspread. Stängd marknad (sentiment < −0,4 och spread > 6 %) betyder att tranchen betalas med kassan. Räcker inte kassan säljs fastigheter till 20 % rabatt. |
| Bostadsprisindex | Drift: tillväxt + inflation − 8·(styrränta − neutral ränta), plus brus. Förlusterna på bolån multipliceras med 1 + 10·max(0, fall från toppen − 10 %). |
| Swap | Rörlig ränta (Stibor) = styrränta + 0,2 procentenheter. Nominellt belopp 1 MSEK per kontrakt. Säkerhet 3 % av det nominella beloppet. Löptid 2, 5 eller 10 år. |
| Rykte | Kursdrift ±0,06. Tillsynsmätaren +15. Handel i aktien inom ±10 dagar ger ytterligare +30 för marknadsmanipulation. Spärrtid 21 dagar per bolag. |
| Stämning | Kostar 2 MSEK. Målbolagets kurs −3 %. Dom efter 126 dagar: 75 % ogillas (spelaren betalar 5 MSEK och karman −15), 25 % förlikning (spelaren får 3 MSEK). |
| Blankningsrapport | Kräver blankad position. Svagt bolag: −20 % drift. Starkt bolag: −8 %, återhämtning efter 21 dagar, tillsynsmätaren +35 och karman −10. |
| Rapportsäsong | Dag 1–15 i kvartalet, bestämd av en hash av bolagets id. Konsensus = prognos × (1 + brus på ±10 %). |
| Sammanläggning | Kurs under pennyaktiegränsen i bolagets valuta i 21 dagar. Faktor 10 från 0,10 kr, 100 från 0,01 kr, annars 1 000. |

"Svagt bolag" betyder minst ett av följande:
- kreditspread över 4 %
- negativt rullande resultat
- kovenantbrott
- dolda reserver som släpps

## Vägval

- **Riksbanken: alla länder (vald) eller bara Sverige.** Alla länder kostar lite mer, men varje land fungerar på samma sätt och valutorna reagerar konsekvent.
- **Fastigheter: egen bok för fastighetsbolag (vald) eller generell skuldmodell för alla bolag.** En egen bok ger riktiga nyckeltal. En generell modell vore enklare men lär ut mindre. Räntebindning genom swap blir ändå generell, via `rateFix` på alla bolag.
- **Rapportdagar: bokslut vid kvartalsskiftet och publicering senare (vald), eller bokslut på rapportdagen.** Med det valda sättet ligger utdelning, banker och konkurskontroll kvar vid kvartalsskiftet. Det som skjuts upp är bara när rapporten syns, nyheten och kursreaktionen.

## Gränssnitt

Allt byggs i det moderna temat och syns även i det klassiska.

- **Räntor:** Riksbankskort med nästa beslut, räntebana, senaste beslut och överraskning. Bostadsprisindex. Swappar.
- **Derivat:** strategibyggare med diagram över vinst och förlust vid förfall.
- **Bolag:**
  - fastighetspanel med LTV, ICR, förfallostege och kovenanter
  - smutsiga knep, med varningstext
  - konverteringsknapp för konvertibler
- **Översikt och Marknad:** rapportkalender för de kommande 15 dagarna, med konsensus.
- **Styrelse:** sälja och köpa fastigheter, binda räntan med swap.

## Teknik

- Världsversion 6 med migrering från version 5.
- Nya moduler: `centralBank.ts`, `property.ts`, `housing.ts`, `reports.ts`, `split.ts`, `dirty.ts`, `instruments/swaps.ts`, `instruments/strategies.ts`.
- Nya Actions: `strategy`, `convert`, `dirty`. Swappar handlas via `deriv` med nyckeln `SWP:`. Fastigheter och räntebindning är nya CorpOp: `sellProperty`, `buyProperty` och `rateHedge`.

## Lämnas till byggaren

- Exakta formuleringar i nyheter, utifrån tonen i de befintliga nyheterna.
- Startvärden för fastighetsböckerna utifrån seed-data. Belåningsgraden ska landa på 40–55 %.
- Utformningen av diagram och kort, enligt det moderna temats tokens.
