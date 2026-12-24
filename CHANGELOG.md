# Ändringslogg

Formatet följer [Keep a Changelog](https://keepachangelog.com/sv/1.1.0/) och projektet använder [semantisk versionering](https://semver.org/lang/sv/).

## [0.3.0] – 2026-12-24

Börsposten: tidning, bilder och stadskartor.

### Nytt
- Vänstervyn växlar mellan tidningen *Börsposten*, en bildvy och en stadskarta.
- Förstasidan byggs av spelets nyheter: huvudnyhet, notiser, citat, marknadsruta och väder efter börsstämningen.
- Illustrationer i gravyrstil: tre fotografier och sex kodritade motiv som väljs efter nyhet och bransch.
- Kartor över Stockholm, Helsingfors, Köpenhamn, Oslo och Reykjavik med alla bolags huvudkontor (riktiga adresser där de är kända, annars fiktiva). Klicka på ett kontor för aktie- och bolagsdata.
- Nyhetsremsa och kurstavla längst ned med livedata från spelet.
- Spelkalender med riktiga veckodagar och datum.

### Ändrat
- 3D-staden och beroendet three är borttagna.
- Kvartalsrapporter prioriteras lägre än större nyheter på förstasidan.

## [0.2.0] – 2026-12-24

Etapp 2: koncerner och bolagsstyrning.

### Nytt
- Styrelserum för bolag du kontrollerar: utdelningsandel, extrautdelning, återköp, FoU- och marknadsföringsbudget, kostnadsprogram, VD-byte, avyttring, lån med kovenant och autopilot.
- FoU, marknadsföring, VD-skicklighet och omstruktureringar påverkar bolagens tillväxt och marginal med realistisk eftersläpning.
- Koncerner: kontrollerade bolag får investeringskonto, kan köpa aktier och lägga bud; innehav i koncernen räknas ihop för flaggning, budplikt och kontroll.
- Eget holdingbolag med aktieägartillskott, utdelning enligt förenklade 3:12-regler 2026 och bolagsskatt på kapitalplaceringsandelar (näringsbetingade andelar skattefria).
- AI-ägda bolag sköts med autopilot.
- Inlåningsränta på kontanter.
- Ordlistan utökad till 87 begrepp, handboken med kapitlen *Styr ditt bolag* och *Holdingbolag och koncerner*.
- Sparfiler migreras automatiskt från version 1.

### Rättat
- Blankning kontrolleras mot säkerheten när ordern läggs.
- ISK-schablonintäkten har golvet 1,25 %.
- Historiken över avslutade bud begränsas i mycket långa spel.
- Kontrollägaren räknas om efter varje fullföljt bud.
- Avnoterade dotterbolag värderas löpande mot verkligt värde.
- Investeringskonton kan inte blanka och värderas med tecken; uttag begränsas till kontots fria värde.
- Överföringar till och från holding- och koncernkonton nekas, så 3:12-skatten kan inte kringgås.
- Budplikt via koncern verkställs med alla partens konton.
- Bolag får inte köpa egna aktier eller aktier i moderbolaget via investeringskontot.
- Avyttring prissätts efter bolagets egen värdering; avyttring och kostnadsprogram har ett års karenstid och kostnadsprogram kräver kassa.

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
