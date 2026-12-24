# Börsposten – ny vänstervy och nyhetsremsa (v0.3.0)

**Mål:** Ersätt 3D-staden med en vänstervy som växlar mellan tidningen *Börsposten* (förstasida byggd av spelets nyheter), illustrationer i kopparstickstil och en lekfull stadskarta över huvudstaden med bolagens huvudkontor. Lägg till en lower third med nyhetsremsa och rullande kurstavla med livedata.

**Beslut (användaren 2026-12-24):** användarens bilder (teamet, valvet, tåget) + kodritade SVG-illustrationer i samma sepiastil; tidningen heter Börsposten (inget Iver Times-innehåll); en stadskarta per huvudstad (Stockholm, Helsingfors, Köpenhamn, Oslo, Reykjavik) med verkliga adresser där de är kända och fiktiva annars (märkta); 3D-staden tas bort.

## Uppgifter
1. `src/media/calendar.ts` – `gameDate(day)` (börsdagar från måndag 4 jan 2027, helger hoppas över, svensk veckodag). Test.
2. `src/media/illustrations.ts` + `src/ui/art/*.tsx` – bildbank (3 foton + 6 SVG: börsgolv, fabrik, hamn, oljeplattform, laboratorium, stadssiluett) och `pickIllustration(news, sector?)`. Test: bank→valvet, uppköp/VD→teamet, konjunktur→tåget, sjöfart→hamn.
3. `src/media/frontpage.ts` – `buildFrontPage(view)`: huvudnyhet (regelnyheter/uppköp först), tre spalter, citatruta, väderruta från sentiment, marknadsruta. Test.
4. `src/media/hq.ts` + `src/media/maps.ts` – kartgeometri per huvudstad (vatten, land, parker, gator, stadsdelar) och `hqFor(company)` med deterministisk placering i stadsdel efter bransch; verkliga adresser för kända huvudkontor. Test: alla bolag får position inom kartan, deterministiskt, Ericsson i Kista med verklig adress, fiktiva märkta.
5. UI: `LeftPane` (flikar + autoväxling var 15:e sekund, pausar vid interaktion/hovring), `Newspaper`, `PictureView`, `CityMap` (zoom/panorering, markörer, informationskort med *Öppna bolaget*), `LowerThird` (nyhetsremsa + kurstavla, JS-driven rullning som inte startar om vid uppdatering). Ta bort `src/scene`, `CityView`, three-beroenden. Tester: `buildTickerItems`, lägesväxling.
6. README/handbok/ändringslogg, nya skärmbilder och banner, granskning, release `v0.3.0`. Färdplanens instrumentetapp blir v0.4.
