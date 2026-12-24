# Ändringslogg

Formatet följer [Keep a Changelog](https://keepachangelog.com/sv/1.1.0/) och projektet använder [semantisk versionering](https://semver.org/lang/sv/).

## [0.1.0] – 2026-12-24

Första spelbara versionen (etapp 1).

### Nytt
- Simuleringsmotor med konjunkturcykel, fem centralbanker, valutor, råvaror och branschefterfrågan.
- 435 riktiga nordiska börsbolag från Stockholm, Helsingfors, Köpenhamn, Oslo och Reykjavik, inklusive First North och Euronext Growth.
- Kursbildning från fundamenta, ränta, sentiment, nyheter och orderflöde med likviditet och slippage.
- ISK med schablonskatt och AF-konto med kapitalvinstskatt enligt 2026 års regler.
- Belåning med marginalkrav och tvångsförsäljning, samt blankning med låneavgift och blankningsrapport.
- Flaggning, budplikt per land, uppköpserbjudanden, budstrider och tvångsinlösen.
- Fyra AI-motspelare med olika investeringsstil.
- 65 händelser på makro-, bransch- och bolagsnivå.
- Spelläge med två mål (kan spelas vidare) och oändlig sandlåda.
- Handelsterminal i finanstidningsstil med ordlista på 64 begrepp.
- 3D-stad med ett torn per bolag och animationer för övertagande, konkurs och marknadsväder.
- Sparplatser i webbläsaren samt export och import av sparfiler.

### Rättat inför release
- Ett fullföljt frivilligt bud skapade felaktigt en ny budplikt, vilket gav upprepade tvingade bud.
- Tvångsinlösen utan full kassa kunde ge negativ kassa; underskottet bokas nu som förvärvslån.
- Utländska innehav visades i fel valuta i portföljen.
- Knappen Sälj kunde oavsiktligt öppna en blankning.
- Tvångsförsäljning sålde hela innehav på en dag utan likviditetstak eller kurspåverkan.
- Budpriset följde med när ett annat bolag valdes.
- Ofullständiga sparfiler ger nu ett tydligt felmeddelande i stället för att spelet tyst slutar fungera.
