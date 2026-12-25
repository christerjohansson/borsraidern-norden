# Etapp 6 – Historia och tillsyn (v0.6.0) – design

Beslutat med Christer 2026-12-25 utifrån idédokumentet "Börsraidern Norden – idéer till nästa version".

## Syfte

Göra Börsraidern pedagogiskt och nordiskt på ett sätt som Wall Street Raider inte är: verkliga kriser ur nordisk börshistoria dyker upp i fritt spel, insiderinformation och tillsyn får konsekvenser, och spelaren får reflektera över sina beslut. Målgrupp: gymnasium och högskola.

## Beslut

| Fråga | Beslut |
| --- | --- |
| Verkliga skandaler | Spelas med **påhittade bolag och personer**. Ingen verklig person pekas ut. |
| Scenarier | **Händelsekedjor i fritt spel**, inte separata kampanjer. |
| Målgrupp | Gymnasium och högskola. |
| Bilder | NanoBanana-foton i 50-talsgravyrstil (`docs/bildprompter.md`); kodritade SVG som reserv. |
| Arkitektur | Motorn hålls avskild. En **enkel lokal server** byggs sist i etappen; ingen inloggning. Flera spelare, klassrum och moddar i v0.8. |

## Innehåll

1. **Påhittade bolag.** Åtta bolag, märkta `fictional`, noterade från start: Kronholms Tändsticks, Sundbanken, Framtidsnät, Östersjö Finans, Bärnstensbanken, Kvarnberg Fastigheter, Ljusberg Teknik, Polstjärnan Gruv. Märks "påhittat bolag" i gränssnittet.
2. **Händelsekedjor.** Sju kriser (Tändsticksimperiet, Räntan 500 %, IT-bubblan, Finanskrisen, Tvättade miljarder, Räntechocken, Noteringsboomen) i `src/data/chains.json`. Varje kedja har 3–6 steg med dagsförskjutning, nyhet (med bild-id), effekter på makro, bransch och påhittade bolag, samt reflektionsfrågor. Högst en aktiv kedja, varje kedja högst en gång per spel, låg sannolikhet (≈ en kedja per två–tre år), egen slumpström. Första steget ger en specialutgåva av Börsposten.
3. **Tillsynsmätare (0–100) per människa.** Höjs av insiderhandel på tips, insiderdilemmat, fördröjd publicering i kedjornas dilemman, vite för budplikt och handel i det egna bolaget under stängd period (21 börsdagar före kvartalsskiftet). Sjunker 0,2 per dag. Steg: 30 brev från FI, 55 utredning (42 dagar, sedan sanktionsavgift 2–10 % av förmögenheten), 80 handelsförbud 63 dagar. Svårighetsgrad skalar ökning och minskning.
4. **Kontakter.** Sju kontakter med roll och tillförlitlighet. Tips ungefär var 20:e börsdag: bolag, riktning, horisont, insider eller inte. Sanna tips slår igenom som kursrörelse vid horisonten. Handel i tipsets riktning på insidertips medan tipset gäller ger tillsynsökning och sänkt karma.
5. **Reflektion.** När en kedja tar slut skapas en reflektion: spelarens avkastning mot NORDENINDEX under perioden, antal affärer, tre frågor och en lärdom. Dialog där svaren sparas i världen.
6. **Beteendefinans och index.** Affärslogg för människan; mått: realiserade vinster mot förluster (dispositionseffekt), köp efter uppgång (flockbeteende), omsättningshastighet. Avkastning mot index sedan start och senaste året.
7. **Begrepp när de behövs.** Första gången spelaren närmar sig budplikt, passerar en flaggningsgräns, får marginalkrav, blankar eller handlar under stängd period visas ett kort med ordlistans förklaring.
8. **Privatekonomi.** Nytt konto KF (kapitalförsäkring): schablonskatt som ISK, gemensam skattefri nivå 300 000 kr, ingen blankning eller belåning, aktierna ägs formellt av försäkringsbolaget och ger inga röster.
9. **Bevakningslista och larm.** Stjärnmärkning, kurslarm över/under, färdiga filter: bevakade, hög belåning och fallande kurs, låg P/E, hög direktavkastning, påhittade bolag.
10. **Svårighetsgrad, prestationer, utmaningar.** Svårighetsgrad lätt/normal/svår (startkapital, tillsyn, visad tillförlitlighet för tips). Tolv prestationer. Tre utmaningar: kontroll via A-aktier för under 100 Mkr, pressa blankaren i Polstjärnan Gruv, notera ett First North-bolag.
11. **Bilder.** Illustrationstabell med alla id:n ur bildprompterna; foto i `public/img/<id>.jpg` med SVG-reserv om filen saknas. Händelser och kedjesteg pekar ut bild-id.
12. **Lokal server.** `npm run server` bygger och startar motorn i Node (HTTP + Server-Sent Events, inga nya beroenden). Gränssnittet ansluter med `?server=http://localhost:8787`, annars Web Worker.

## Världen

Version 5 med migrering från v4: `chains`, `tips`, `humanTrades`, `humanHistory`, `reflections`, `concepts`, `achievements`, `challenges`, `watchlist`, `alerts`; `PlayerInfo` får `heat`, `heatStage`, `investigationUntil`, `tradingBanUntil`; `GameConfig.playerDifficulty`; `NewsItem.image` och `NewsItem.chainId`; `AccountType` får `KF`.

## Inte i v0.6

Fastigheter och bolån, swappar, konvertibler, optionsstrategier, smutsiga knep, Riksbanken som aktör, rapportdagar, sammanläggning (v0.7). Klassrum, flera spelare, moddar (v0.8). Handels-API (senare).
