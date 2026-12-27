# Börsraidern Norden v0.8–v0.9 "Klassrum, moddar och flerspelare" – design

Datum: 2026-12-27. Bygger på idédokumentet, färdplanen i README och Christers svar 2026-12-27.

## Syfte

Spelet ska kunna användas i undervisning på gymnasiet och högskolan. Läraren ska kunna låta en hel klass spela samma marknad och jämföra resultaten. Eleverna ska kunna spela mot varandra i samma marknad. Lärare och elever ska kunna lägga till egna bolag.

## Christers beslut

| Fråga | Svar |
|---|---|
| Hur klassrummet fungerar tekniskt | Båda varianterna: startkod och resultatfil som grund, och live via en lärarserver som tillval |
| Flerspelare | Samtidigt via servern, var och en på sin dator |
| Vad som kan moddas | Egna bolag |
| Hur en modd läses in | Importera en fil i spelet |

## Mål

### Del A – v0.8.0 "Klassrum och moddar" (ingen server)

1. **Moddar med egna bolag.**
   - En JSON-fil med bolag importeras vid Nytt spel.
   - Filen kontrolleras: format, gränser för alla värden och unika id.
   - Bolagen läggs till bland de riktiga och märks som moddade. Det går också att välja att bara spela med moddens bolag.
   - Modden följer med sparfilen.
2. **Startkod.**
   - Läraren skapar en kod av inställningarna: frö, startkapital, motspelare, svårighet, spelets längd och eventuell modd.
   - Eleverna anger koden vid Nytt spel och får exakt samma marknad.
3. **Resultatfil.**
   - I ett klassrumsspel loggas alla beslut med dag och klockslag.
   - Vid spelets slut, eller när eleven vill, laddas en resultatfil ned med kod, namn, logg och resultat.
4. **Lärarvyn.**
   - Läraren skapar koder och läser in elevernas resultatfiler.
   - Varje fil verifieras genom att spelet spelas om från loggen, eftersom motorn är deterministisk.
   - Lärarvyn visar en topplista och kan exportera den som CSV.
5. **Lärarhandledning och moddguide.** `docs/LARARHANDLEDNING.md` innehåller lektionsupplägg för gymnasiet och högskolan. `docs/MODDAR.md` beskriver moddformatet, med en exempelmodd.

### Del B – v0.9.0 "Flerspelare och live-klassrum" (server)

6. **Flera mänskliga spelare i samma värld.**
   - Motorn klarar 2–40 människor plus AI.
   - Varje spelare har egna konton och sin egen tillsynsmätare, egna kontakter, dilemman, reflektioner, prestationer och utmaningar.
7. **Spelrum på servern.**
   - `npm run klassrum` startar servern i skolans nät och visar en rumskod och en länk.
   - Eleverna öppnar länken, anger rumskod och namn och spelar i samma marknad samtidigt.
8. **Värden styr tiden.** Läraren eller värden styr hastigheten och kan pausa. Ett dilemma pausar inte de andra. Det har en tidsfrist, och när den går ut väljs det försiktiga alternativet.
9. **Lärarens livevy.** Lärarens livevy visar topplista, tillsyn och karma i realtid. Läraren kan pausa, ta bort en spelare och exportera CSV.

## Utanför v0.8–v0.9 (icke-mål)

- Bara egna bolag kan moddas. Egna händelser, kriser och scenarier kan komma senare.
- Ingen internettjänst och inga konton. Servern körs i skolans nät eller på en egen dator.
- Inget handels-API för robotar.
- Det går inte att spela flera spelare turvis på samma dator.

## Det som får inte hända (anti-mål)

- En modd får aldrig köra kod. Den är data som kontrolleras, och texterna visas som text.
- En elev ska inte kunna fuska fram ett bättre resultat i resultatfilen utan att det syns vid verifieringen.
- Servern får inte bli åtkomlig utanför skolans nät av misstag. Den är bara lokal som standard. Nätläget kräver flaggan `--natverk`, och varje spelare behöver en hemlig nyckel.
- Enspelarläget och gamla sparfiler får inte gå sönder.

## Regler och värden

| Område | Värde |
|---|---|
| Moddfil | Högst 1 MB och högst 200 bolag. Varje id börjar med `mod-`. Bolagen märks `fictional` och `dataQuality: 'fiktiv'`. |
| Gränser för bolag | Börsvärde 10 Mkr–5 000 mdr. Omsättning och nettoskuld i rimliga intervall mot börsvärdet. Aktieslag 1–3 och röster per aktie 1–10. Land, valuta, lista och bransch ur de befintliga listorna. Valutan måste höra till landet. |
| Startkod | Formen `BR8-XXXX-XXXX-XXXX` (base32 med kontrollsiffra). Koden innehåller version, frö, kapital, AI, svårighet, längd i år (1–10) och de fyra första tecknen i moddens kontrollsumma. |
| Logg | `{ day, f, a }` för varje åtgärd, där `f` är klockslaget under börsdagen 0–1. `continue` och dilemmaval räknas också som åtgärder. |
| Verifiering | Spela om loggen och jämför förmögenheten (avrundad till hela kronor) och kontrollsumman för slutvärlden. |
| Topplista | Namn, förmögenhet, avkastning mot NORDENINDEX, karma, högsta tillsynsnivå, antal affärer och om filen är verifierad. |
| Server i nätläge | Lyssnar på 0.0.0.0 bara med `--natverk`. Höst-namnet ska vara en av datorns egna adresser. Gränssnittet levereras från samma server, så CORS kan förbli strikt. |
| Nycklar | Rumskod med 6 tecken. Spelarnyckel och lärarnyckel på 128 bitar från `crypto.randomBytes`. |
| Spärrar per spelare | Högst 20 meddelanden per sekund och 64 kB per meddelande. Högst 40 spelare. |
| Dilemma i flerspelare | Tidsfrist 5 börsdagar. Därefter väljs det första alternativet, som alltid är det lagliga. |
| Ögonblicksbilder | I flerspelarläget får varje klient högst en per sekund, byggd för just den spelaren. |

## Vägval

- **Verifiering: spela om loggen (vald) eller signera filen.** En signatur går att förfalska, eftersom nyckeln måste finnas i spelets kod. Att spela om kostar några sekunder per elev men är säkert, eftersom motorn är deterministisk och inte använder `Math.random` eller klockan.
- **Live-klassrum: alla i samma marknad (vald) eller en egen värld per elev på servern.** En gemensam värld är billig för servern och gör tävlingen verklig. En egen värld per elev går redan att få med startkod och resultatfil.
- **Flera människor: generalisera motorn till en spelarparameter (vald) eller köra en motor per spelare.** En motor per spelare ger ingen gemensam marknad.
- **Uppdelning: två releaser (vald) eller en.** Del A går snabbt och är fristående. Del B kräver en omskrivning av omkring 100 ställen i motorn och en säkerhetsgranskning av servern.

## Gränssnitt

- **Nytt spel:**
  - Fliken *Gå med med startkod*.
  - Knappen *Importera modd* med förhandsgranskning: namn, antal bolag och eventuella fel.
  - Valet *Bara moddens bolag*.
- **Klassrumsspel:**
  - En rad i toppfältet: *Klassrumsspel · slutar år N*.
  - Knappen *Ladda ner resultat*, som också visas automatiskt vid slutet.
- **Lärarvy** (från startsidan):
  - *Skapa startkod*.
  - *Läs in resultatfiler*, där flera filer kan dras in samtidigt.
  - Topplista med status (*verifierad*, *avviker*, *fel kod*).
  - *Exportera CSV*.
- **Flerspelare (del B):**
  - *Anslut till spelrum*: adress, rumskod och namn.
  - Spelarlista med färger.
  - Tidskontrollerna är låsta för den som inte är värd.
  - En nedräkning visar dilemmats tidsfrist.
- **Lärarens livevy (del B):** topplista i realtid, paus och hastighet, ta bort spelare och CSV.

## Teknik

- **Del A, nya moduler:**
  - `src/mods/schema.ts`: moddformat, `validateMod` och `modHash`.
  - `src/classroom/code.ts`: koda och avkoda startkoder.
  - `src/classroom/result.ts`: resultatfil, `replay` och `verify`.
  - `src/ui/Teacher.tsx`: lärarvyn.
- **Del A, ändringar i världen:** `World` får `log?` och `config.classroom?` och `config.mod?`. Alla är valfria, så versionen förblir 6.
- **Del B:**
  - Världsversion 7: spelarbundna fält flyttas till spelaren, och varje människa får egna konton.
  - `HUMAN_ID` byts mot en aktörsparameter.
  - `buildView(w, speed, chain, viewerId)`.
  - `src/server/room.ts`: rum, nycklar och sessioner.
  - `src/server/http.ts` får ett nätläge och statiska filer.
  - Ett eget kommando för klassrummet.

## Lämnas till byggaren

- Exakt utseende på lärarvyn och anslutningsskärmen, enligt det moderna temats tokens.
- Formuleringar i lärarhandledningen, utifrån de pedagogiska principerna i idédokumentet.
