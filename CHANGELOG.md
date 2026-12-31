# Ändringslogg

Formatet följer [Keep a Changelog](https://keepachangelog.com/sv/1.1.0/) och projektet använder [semantisk versionering](https://semver.org/lang/sv/).

## [0.15.0] – 2026-12-31

### Tillagt
- Flera spelare vid samma dator: 2–4 spelare turas om i samma marknad, med en skärm mellan spelarna som inte visar någons affärer. En runda är en vecka, en månad eller ett kvartal, och vem som börjar växlar.
- Vinnare i fyra kategorier: störst förmögenhet, bästa affär, mest makt och bästa beslut.
- Spelet kan installeras på surfplatta, mobil och dator från webbläsaren och fungerar utan internet. *Maktspelet-webbapp.zip* i releasen innehåller hela spelet för en egen webbserver.
- Gränssnitt för surfplatta och mobil: hopfällbar meny, fast tidsrad och större tryckytor.
- Moddar version 2 med egna händelser och scenarier, och exemplet *Stormen över Västkusten*.
- Levande Nordenkarta: länderna färgas efter dagens rörelse, och stormar, oljepriset, elpriset, hamnstrejker och val visas som märken.
- Parlamentsval vart fjärde år i varje land, som påverkar stämningen på börsen.
- Handboken avsnitt 47–50, moddguiden för version 2 och en ny lektion i lärarhandledningen.

### Rättat
- Fel från motorn visas på startsidan i stället för att knappen inte gör något.
- Bolag som du kontrollerar genom andra bolag räknas i din andel av börsvärdet.

## [0.14.0] – 2026-12-30

### Tillagt
- Sidan *Mitt bolag*: när holdingbolaget är värt minst 25 Mkr bildar du investmentbolag, operativa bolag, banker och försäkringsbolag. Bank och försäkringsbolag kräver 5 respektive 4 miljoner euro och ett tillstånd som tar 60 börsdagar.
- Vd och styrelse i egna bolag: tre vd-kandidater per kvartal med lön efter bolagets storlek, 3–7 ledamöter och val av ordförande. En oberoende ordförande avsätter vd:n efter fyra förlustkvartal i rad. Investmentbolag förvaltas av holdingbolaget utan vd.
- Notering av egna bolag med minst 250 Mkr i eget kapital, där du säljer 10–50 %.
- Försäkringsbolagets inställningar: underwriting-takt, premienivå, återförsäkring, aktieandel och reservernas försiktighet. Solvenskvoten följs varje kvartal; under 1,0 stoppas utdelningen och under 0,5 två kvartal i rad likvideras bolaget.
- Bankens inlåningsränta kan sättas upp till en procentenhet över eller under det vanliga. Sänkt ränta får kunderna att flytta, och banken lånar då dyrare på marknaden.
- Historisk kampanj med sju kapitel, egen färgsättning per epok och sparade klarade kapitel.
- Processbetyg under *Lärande* och i lärarvyn och CSV-filen: spridning, risk, regler och reflektion, med vanliga beteendemönster.
- Verktyget *Värdera bolaget* med kassaflödesvärdering över fem år.
- Sparläge för nybörjare: 10 000 kr på ISK, månadssparande i en fond, ingen blankning, inga lån eller uppköp och knappen *Hoppa ett år*.
- Handboken avsnitt 41–46, två nya lektioner i lärarhandledningen (en per kampanjkapitel och sparläget) och nya begrepp i ordlistan.

### Rättat
- En likvidation räknar inte längre pengarna på bolagets investeringskonto två gånger.
- Byter du vd i styrelserummet eller blir vd själv slutar en tidigare vd-lön att betalas.
- Sparläge och kampanj följer inte med in i ett spelrum.

### Borttaget
- Det klassiska utseendet och bildvyn. Spelet har nu bara det moderna gränssnittet.

## [0.13.1] – 2026-12-30

### Rättat
- Motspelare från en modd får sitt citat och kännetecken i Börspostens artiklar.
- Börsposten räknar en affärs värde på det som faktiskt köptes eller såldes, inte på ordern.
- Robotens årsavgift dras även när roboten är avstängd.
- Roboten går inte att köpa om holdingbolaget inte har pengar kvar att handla för, och månadsrapporten visar aldrig ett ogiltigt värde.
- Roboten respekterar handelsförbud även när den handlar fonder, och avvisar okända strategier.
- Ryktena från oetiska motspelare skiljer sig mellan spel.
- En etisk motspelare skriver bara om en försäljning som faktiskt blev av.
- Holdingbolaget beskattas för vinster när en fond stängs och för obligationer i en konkurs.
- Modd-kontrollen ändrar inte längre filen den kontrollerar.

## [0.13.0] – 2026-12-30

### Tillagt
- Tolv påhittade motspelare med porträtt, hemland, stil, riskvilja, etik och favoritbranscher. Välj 0–6 motspelare i Nytt spel och dra nya om du vill möta andra.
- Sju nya spelstilar: tillväxtinvesterare, aktivist, pensionsförvaltare, bankir, ägarsfär, algoritmhandlare och blankare.
- Motspelarna minns: den som förlorat ett bolag till dig bjuder emot dina bud med högre premie. Etiska motspelare säljer av när du fuskar, och oetiska sprider rykten om dina bolag och riskerar själva tillsyn.
- Börsposten om motspelarna: veckans affär, intervju och maktlista varje kvartal och artiklar om budstrider, med porträtt.
- Sidan Motspelare med porträtt, stil, kännetecken, förmögenhet och vad de tycker om dig. Porträtt som inte är klara visas med en platshållare.
- Egna motspelare i moddar (fältet `personas`).
- Holdingbolaget kan äga fondandelar, obligationer, köpta optioner, terminer och krypto. Vinster och räntor beskattas med bolagsskatt, och fondandelar ger schablonintäkt på 0,4 % av värdet vid årets början.
- Handelsrobot i holdingbolaget med tre strategier (Trendföljaren, Värdejägaren och Balanseraren), stoppförlust, fasta gränser och månadsrapport mot Nordenindex.
- Sex nya begrepp i ordlistan, handboken avsnitt 39 och 40 och en ny lektion i lärarhandledningen.

### Ändrat
- Samma startkod ger en annan marknad än i 0.12, eftersom motspelarnas personlighet påverkar deras beslut.

## [0.12.1] – 2026-12-30

### Tillagt
- 41 nya bilder till Börsposten för makrohändelser och bolagshändelser, med beskrivande alt-texter.
- Porträtt av motspelarna i topplistan och bland bolagets ägare. Tre porträtt är klara; övriga motspelare visas med en platshållare.

### Ändrat
- En ägare med över hälften av rösterna blir ordförande direkt, utan att vänta på stämman.
- Konvertibler i ett bolag som slås ihop går att konvertera till det överlevande bolagets aktier enligt bytesförhållandet.
- När en blankning och ett långt innehav möts i en fusion nettas de, och vinsten eller förlusten bokförs.
- Samma startkod ger en annan marknad än i 0.11 och tidigare, eftersom motspelarna nu gör fler slumpdragningar (budstrider, fusioner, sakutdelningar och greenmail). Loggar och startkoder från äldre versioner spelas därför inte om likadant.

## [0.12.0] – 2026-12-30

Ägarmakt och företagsaffärer.

### Tillagt
- **Årsstämman:** varje bolag håller stämma på våren före utdelningen. Med minst 20 % av rösterna kandiderar du som ordförande; av de små ägarna kommer 30 %, så 25 % kan räcka. Ordföranden styr bolaget och får styrelserummet utan att äga hälften av rösterna, så länge innehavet är minst 20 %. Motspelare med minst 20 % kandiderar själva, och aktivister med minst 10 % kräver extra utdelning i bolag som du styr. Avsnittet *Årsstämmor* finns under *Uppköp*.
- **Ägarkartan:** en ny sida med ägarsfärer, kontrollkedjor uppåt, större ägare med röster och kapital, innehav nedåt och substansrabatt för investmentbolag.
- **Budstrider och styrelsens försvar:** styrelsen rekommenderar bud med minst 30 % premie och avråder annars. Enligt passivitetsregeln får den inte stoppa budet, men den söker en vit riddare: den minst aggressiva motspelaren som har råd bjuder tio procentenheter mer. Motspelare bjuder också över varandra.
- **Fusion genom aktiebyte:** slå ihop ditt bolag med ett annat noterat bolag. Stämman i målbolaget måste säga ja med två tredjedelar av rösterna. Motspelare slår ibland ihop sina bolag i samma bransch.
- **Sakutdelning:** dela ut aktierna i ett dotterbolag till ägarna enligt Lex Asea; ett onoterat dotterbolag noteras med egen kurs. Motspelare gör det också.
- **Aktiesplit:** när kursen har fördubblats och legat över 1 000 kronor (100 euro) i 21 börsdagar delar bolaget upp aktierna 1:2, 1:5 eller 1:10.
- **Inlösen av obligationer:** bolagsobligationer kan lösas in efter två år. Bolag löser in när räntan har fallit minst 1,5 procentenheter under kupongen; i bolag du styr gör du det själv. Tolv stora bolag har obligationer från start.
- **Greenmail:** kräv att ett bolag köper tillbaka din post med 20 % premie – en otillåten affär som höjer tillsynsmätaren kraftigt. Motspelare kan kräva greenmail av bolag du styr.
- **Flytta pengar:** en ny panel under *Portfölj* med *Från*, *Till*, belopp och snabbval. Knappen säger exakt vad som händer; till holdingbolaget blir det tillskott och därifrån utdelning med förhandsvisad 3:12-skatt.
- Åtta nya begrepp i ordlistan: årsstämma, styrelseordförande, passivitetsregeln, fusion, sakutdelning, Lex Asea, substansrabatt och inlösen. Vit riddare och greenmail har nya förklaringar.
- En webbsida om spelet på GitHub Pages, i spelets färger och typsnitt. Den har aktuella skärmbilder, de sju kriserna, fyra sätt att spela, ett urval ur ordlistan och ett reglage som visar när flaggning, budplikt och tvångsinlösen inträffar i Sverige och Norge. Sidan bor i grenen `gh-pages` och publiceras därifrån.
- En lättare webbversion av spelet går att prova direkt på webbsidan, under `/spela/`. Den har bara Stockholmsbörsen, varar ett spelår och sparar inte. När året är slut visas resultatet och en länk till fullversionen. Webbversionen byggs med `npm run build:webb`, och `scripts/uppdatera-webbsida.sh` lägger den i `gh-pages` vid varje release.
- Marknad visar bara länder som har bolag i spelet, och Nordenkartan visas bara när bolagen finns i flera länder. Startups hamnar bara i länder som finns i spelet.

### Ändrat
- **Skuld kostar:** är nettoskulden mer än tre gånger rörelseresultatet tar bankerna ut en procentenhet extra ränta per gång, högst sex. Ett bolag med förlust och skuld betalar fyra procentenheter extra. Börsposten skriver när skulderna tynger ett bolag som en spelare styr, till exempel efter ett LBO.
- Nordenkartans etiketter säger *noterade*, och skärmläsare får antal bolag, börsvärde och dagens rörelse.
- Med bara svenska bolag heter indexets nyckeltal *Stockholmsbörsen*, och vänsterpanelen i det klassiska temat har inget kartläge.
- Spelets tidigare namn är borttaget överallt, även i filformat och lagring. Moddar heter nu `maktspelet-modd` och resultatfiler `maktspelet-resultat`, startkoder börjar med `MS1-` och sparade spel lagras under ett nytt namn. **Moddar, resultatfiler, startkoder och sparade spel från tidigare versioner går inte att använda längre.**
- README nämner inga förebilder.
- `main` är produktionsgrenen och `develop` utvecklingsgrenen. Byggflödet för Windows-programmet bygger och släpper bara när versionstaggen ligger på `main`; en tagg på en annan gren hoppas över, och manuell körning fungerar bara från `main`.

### Rättat
- Releasetexten skrivs direkt som UTF-8-fil, och taggnamnet går via en miljövariabel i stället för direkt i skalkommandot.
- Kartskriptet hämtar Natural Earth från en fast version (v5.1.2) och laddar ned atomärt.
- Börspostens bildtext om huvudkontor är ersatt, eftersom stadskartorna är borta.

## [0.11.0] – 2026-12-30

Nordenkartan.

### Tillagt
- **Nordenkartan:** en realistisk karta över hela Norden, ritad ur Natural Earth, med havsdjup, sjöar, älvar, glaciärer och gränser. De fem huvudstäderna är markerade med sin börs (Nasdaq Stockholm, Oslo Børs, Nasdaq Copenhagen, Nasdaq Helsinki och Nasdaq Iceland), antal noterade bolag, börsvärde och dagens rörelse.
- Klicka på en huvudstad så öppnas *Marknad* med det landets bolag, där du köper och säljer som vanligt. Det fungerar i båda temana.
- Kartbilden är inbyggd i spelet och fungerar utan internet, även i Windows-programmet. Skriptet `scripts/karta/rita_norden.py` ritar om den.

### Ändrat
- Sidan *Stadskarta* heter nu *Nordenkarta*, och vänsterfältet i det klassiska temat visar Nordenkartan.
- Nya skärmbilder och ny banner.

### Borttaget
- Stadskartorna över Stockholm, Oslo, Köpenhamn, Helsingfors och Reykjavik, och bolagens huvudkontor och adresser.

## [0.10.1] – 2026-12-30

Småsakerna som sköts upp i 0.10.0, och en ny banner.

### Ändrat
- Ny banner i README i spelets moderna stil, med översikten bredvid namnet. Källan finns i `docs/images/kalla/banner.html`.
- Alt-texterna i README och handboken beskriver de nya skärmbilderna.
- Releasen som GitHub Actions skapar får namnet *Maktspelet vX.Y.Z* och versionens text ur ändringsloggen.
- Alla Python-beroenden till Windows-programmet är låsta, även de indirekta, så att två byggen av samma tagg ger samma program.

### Rättat
- Windows-programmet kontrollerar porten genom att binda den. En port som Windows reserverat eller som ett annat program använder ger ett eget besked i stället för en felsida, och två starter nästan samtidigt öppnar bara ett spelfönster. En omstart direkt efter att spelet stängts fungerar som vanligt.
- Spelrummets server använder en monoton klocka när den läser om datorns adresser, så att en ändrad systemtid inte fördröjer en ny adress.
- `npm run desktop` anropar `python -m PyInstaller` och fungerar även när PyInstaller inte ligger i PATH.

## [0.10.0] – 2026-12-29

Maktspelet. Makt kostar. Vad är du beredd att betala?

### Ändrat
- Spelet heter nu **Maktspelet** och har sloganen *Makt kostar. Vad är du beredd att betala?* på startskärmen, i README och i Windows-programmet. Repot heter `christerjohansson/maktspelet`.
- Valt tema, sparade spel, moddar, resultatfiler och startkoder följer med från tidigare versioner.
- Exporterade spel heter `maktspelet-dag-N.json`.
- Nya skärmbilder och ny banner i README och handböckerna.

### Tillagt
- **Windows-program:** `Maktspelet.exe` kör spelet i ett eget fönster utan installation, med sparade spel som finns kvar mellan körningarna och *Anslut till spelrum*. Programmet byggs av GitHub Actions när en versionstagg pushas och bifogas till releasen med en kontrollsumma. `npm run desktop` bygger det lokalt på Windows. Menyn *Maktspelet → Till eget spel* leder tillbaka efter ett spelrum, och saknas WebView2 visar programmet var det laddas ner.
- Spelarlistan *Spelare i rummet* finns nu även i det klassiska temat.

### Rättat
- Motspelarna i ett spelrum reagerade bara på den första eleven. Nu bjuder raiders över och utnyttjar marginalkrav för alla elever.
- Byter lärarens dator nätverk eller adress godtar spelrummet den nya adressen utan omstart.
- *Anslut till spelrum* kontrollerar att lärarens server svarar innan sidan byts, så att en felskriven adress ger ett besked i stället för en felsida.

## [0.9.0] – 2026-12-29

Flerspelare och live-klassrum.

### Tillagt
- Spelrum: `npm run klassrum` startar en server i skolans nät med rumskod, en hemlig nyckel per spelare och en lärarnyckel. Servern levererar gränssnittet själv.
- Anslutningsskärm med adress, rumskod och namn, väntläge tills läraren startar, listan *Spelare i rummet* och tidsknappar som är låsta för andra än värden.
- Lärarens livevy: starta spelet, styr tiden, se topplistan i realtid, ta bort spelare och exportera CSV.
- Dilemman i flerspelare har en tidsfrist på fem börsdagar; därefter väljs det lagliga alternativet.
- Lärarhandledningen har ett avsnitt om live-klassrum, nätverk och brandvägg, och handboken ett kapitel om spelrum.

### Ändrat
- Världsversion 7: motorn hanterar flera mänskliga spelare. Varje spelare har egna konton, tips, tillsyn, lärande, bevakning och knep, och personliga nyheter visas bara för den det gäller. Sparfiler från version 6 och äldre flyttas över automatiskt, och enspelarläget fungerar som förut.

### Säkerhet
- Nätläget kräver flaggan `--natverk`. Servern svarar bara på datorns egna adresser, kräver samma Origin som Host, nekar sökvägar med `..`, spärrar 20 meddelanden per sekund och 64 kB per meddelande per spelare, och tar emot högst 40 spelare.
- Aktören bakom varje åtgärd sätts av servern utifrån nyckeln. En klient kan inte handla på någon annans konto eller välja aktör själv.
- Lärarnyckeln fungerar bara på lärarens dator och tas bort ur adressfältet. Läraren kan låsa rummet, och en borttagen elevs dator kan inte ansluta igen.
- Spärrar per elevdator: högst tre spelare och fem anslutningsförsök per minut. Högst två samtidiga anslutningar per nyckel.
- En felformad förfrågan eller ett fel i simuleringen stoppar inte servern; spelet pausas och läraren får veta.
- Ögonblicksbilderna komprimeras (gzip) och talen avrundas, och en klient som inte hinner läsa hoppar över bilder.
- Dolda reserver syns bara för den som kontrollerar bolaget.

## [0.8.2] – 2026-12-29

Gränssnittet på bärbara skärmar och ny README.

### Rättat
- Toppraden med tid, hastighet och knappar bröts till två rader på skärmar mellan 1280 och 1500 px breda. Nu ryms den på en rad: under 1500 px döljs startledet i brödsmulan, under 1400 px initialrutan, och ett långt sidnamn kortas med ellips.

### Dokumentation
- README visar det moderna gränssnittet med elva nya skärmbilder och uppdaterade texter om sidomenyn.

## [0.8.1] – 2026-12-29

Nya bilder i Börsposten.

### Ändrat
- 20 nya gravyrbilder: avsnitt A ersätter de kodritade bilderna (börsgolvet, verkstaden, hamnen, plattformen, laboratoriet och staden) och avsnitt B ger varje bransch en egen bild.
- Beskrivande alt-texter och bildtexter för alla nya bilder.
- Bilderna skalas till 1400 × 933 px.

## [0.8.0] – 2026-12-27

Klassrum och moddar.

### Tillagt
- Moddar med egna bolag: importera en JSON-fil vid nytt spel, med kontroll av alla värden, förhandsgranskning och valet att bara spela med moddens bolag. Modden följer med sparfilen.
- Startkod för klassrumsspel som ger hela klassen samma marknad, med längd 1–10 år och eventuell modd.
- Logg över alla beslut i klassrumsspel och resultatfil som eleven laddar ner.
- Lärarvy: skapa startkoder, läs in resultatfiler, verifiering genom omspelning, topplista och CSV-export.
- Lärarhandledning med lektionsupplägg för gymnasiet och högskolan, och moddguide med exempelmodd.

### Ändrat
- Kurslarm prövas mot stängningskursen i stället för under börsdagen, så att ett klassrumsspel spelas om exakt.
- Startkodens kontrollsiffra räknas modulo 31 och fångar fler felskrivningar.

### Säkerhet
- Omspelningen tillämpar samma regler som spelet: inga beslut på andras konton eller efter slutet, loggen måste gå framåt i tiden och sluta på filens slutdag.
- Läraren jämför moddens hela kontrollsumma, och lärarvyn kräver en giltig startkod innan filer läses in.
- Namn som börjar med =, +, - eller @ skrivs som text i CSV-exporten.
- Moddkontrollen avvisar ärvda nycklar och fel datatyper för land, valuta och bransch.

## [0.7.0] – 2026-12-27

Fastigheter och räntor.

### Tillagt
- Fem centralbanker fattar räntebeslut åtta gånger per år och publicerar en räntebana; överraskande besked flyttar börsen och Riksbankens besked pausar spelet.
- Fastighetsbolag med fastighetsvärde, avkastningskrav, belåningsgrad, räntetäckningsgrad, lånevillkor, förfallostege och refinansiering; tvångsförsäljning vid brutna villkor och stängd obligationsmarknad.
- Bostadsprisindex per land som påverkar bankernas kreditförluster på bolån och räntan på bostadsobligationer.
- Ränteswappar med daglig marknadsvärdering och kvartalsvis nettobetalning; räntebindning för bolag i styrelserummet.
- Konvertering av konvertibler, manuellt och automatiskt vid förfall.
- Åtta optionsstrategier med ett klick, där alla ben läggs i samma affär.
- Smutsiga knep: rykten, trakasserande stämningar och blankningsrapporter, med tillsyn, domstol och karma.
- Rapportsäsong med marknadens förväntan (konsensus), kursgap vid öppning och rapportkalender.
- Automatisk sammanläggning av pennyaktier.
- Ny världsversion 6 med migrering av äldre sparfiler, åtta nya bilder i bildtabellen, 15 nya ordlisteord och tre nya begreppskort.

### Ändrat
- Styrräntan ändras bara på beslutsdagar i stället för varje dag.
- Fastighetsbolagens kreditspread bygger på belåningsgraden.
- Strategibyggaren under Derivat använder motorns strategier; kalenderspreaden har ersatts av condor.

## [0.6.1] – 2026-12-27

Mindre rättningar.

### Rättat
- Prestationen Slog index kräver nu ett helt års historik, så den låses inte upp för tidigt i gamla sparfiler.
- Prestationen Rent spel kräver nu två år utan att tillsynsmätaren har stigit, inte bara att mätaren står på noll.
- Utmaningen Kontroll för under 100 Mkr räknar bara bolag du tar kontroll över efter att utmaningen startat.
- Kurslarm på bolag som avnoterats eller gått i konkurs tas bort med en nyhet.

### Kontrollerat
- Aktier i kapitalförsäkring hanteras rätt vid tvångsinlösen (likviden hamnar på KF-kontot) och vid konkurs (påverkar inte schablonskatten).

## [0.6.0] – 2026-12-25

Historia och tillsyn.

### Tillagt
- Sju historiska kriser som kan slå till i fritt spel (Tändsticksimperiet, Räntan 500 procent, IT-bubblan, Finanskrisen, Tvättade miljarder, Räntechocken, Noteringsboomen), med extra upplaga av Börsposten.
- Åtta påhittade bolag som kriserna drabbar; märkta i gränssnittet.
- Tillsynsmätare med brev, utredning, sanktionsavgift och handelsförbud från Finansinspektionen; stängd period före rapporter.
- Sju kontakter som ger tips, varav vissa är insiderinformation.
- Reflektion efter varje kris, beteendemått (dispositionseffekt och flockbeteende) och avkastning mot NORDENINDEX.
- Begreppskort första gången spelaren stöter på budplikt, flaggning, blankning, marginalkrav, stängd period, insiderinformation och ISK/KF.
- Kapitalförsäkring (KF) med gemensam skattefri nivå med ISK; KF-innehav ger inga röster.
- Bevakningslista, kurslarm och färdiga filter i Marknad.
- Svårighetsgrad för spelaren, tolv prestationer och tre utmaningar.
- Nytt modernt tema med sidomeny, toppfält och översikt; det klassiska tidningsutseendet finns kvar som val.
- Bildtabell med 86 illustrationer för NanoBanana-bilder i `src/assets/img/` och bildprompter i `docs/bildprompter.md`.
- Lokal server: `npm run server` och `?server=` i gränssnittet.

### Ändrat
- Sparfiler uppgraderas till version 5.
- Bilderna flyttade från `public/img/` till `src/assets/img/`.

## [0.5.1] – 2026-12-25

### Rättat
- Två obligationsemissioner samma dag och löptid får egna id; bolagets obligationslån amorteras vid förfall.
- Försäkringsbolagets utlåningsmarginal ändras inte när allokeringen sparas.
- Riktad emission kan bara gå till den beslutandes egna konton; fond- och startupåtgärder från gränssnittet gäller alltid spelaren.
- Pengar från ett oanvänt förvärvslån (LBO) ger inget belåningsutrymme.
- Konkurrensverkets förbud mot ett avnoterat bolag verkställs genom en ny börsintroduktion.
- Egna slumpströmmar per bolag skiljer på id med samma längd.
- *Nästa kvartal* och snabbare tid nekas medan ett etiskt dilemma är öppet.
- Styrelserummets kapitalmarknadspanel nollställs när du byter bolag.
- Gamla startups, börsintroduktioner och konkurrensärenden rensas så att långa spel inte växer obegränsat; snabbare fondvärdering.

## [0.5.0] – 2026-12-25

Kapitalmarknad, etik och ny tid.

### Nytt
- 1×, 5× och 20× är nu börsdagar per minut. Börsdagen visas som en klocka 09:00–17:30 och kurserna rör sig under dagen; order genomförs till aktuell kurs.
- Startups med finansieringsrundor där du kan investera; de lyckas, står still eller går i konkurs.
- Börsintroduktioner med teckning på AF eller ISK, tilldelning vid överteckning och första dagens kursrörelse. Avnoterade bolag kan noteras igen.
- Företrädesemission, riktad emission (två tredjedelar av rösterna) och räddningsemissioner för bolag i kris.
- LBO: bud finansierade med förvärvslån som flyttas ned i målbolaget efter tvångsinlösen.
- Avknoppning och likvidation i styrelserummet.
- Konkurrensverket prövar uppköp som ger över 40 % av en bransch.
- Spelaren som VD med lön, bonus, personaloptioner och VD-skicklighet.
- Karma och etiska dilemman med böter och näringsförbud; dolda reserver som revisorn kan upptäcka.
- Bitcoin och Ethereum (spot och terminer) samt råvarulager för bolag.
- Ny flik *Kapitalmarknad*, dilemmadialog och utökat styrelserum. Ordlistan har 199 begrepp och handboken sex nya kapitel.
- Sparfiler migreras automatiskt till version 4.

### Ändrat
- NORDENINDEX är ett kedjat index: nya noteringar och emissioner flyttar inte indexet.

## [0.4.0] – 2026-12-24

Instrument och banker.

### Nytt
- Optioner på Large Cap, de 30 största Mid Cap-bolagen och NORDENINDEX: Black–Scholes, förfall tredje fredagen, fysisk leverans och kontant avräkning, utfärdande med säkerhet på AF-kontot.
- Optionsterminal med greker, åtta färdiga strategier och resultatdiagram vid förfall.
- Terminer på index, olja, guld, koppar, el, lax och fyra valutor med daglig avräkning och marginalkrav.
- Stats-, bostads- och företagsobligationer, konvertibler, kreditspread efter skuldsättning och 40 % återvinning vid konkurs. Kontrollerade bolag kan ge ut obligationer och konvertibler.
- Index-, sektor- och räntefonder, BULL/BEAR NORDEN X3 och egen fond med prestationsarvode och 10 %-regel.
- Styrning av banker och försäkringsbolag: allokering, utlåningsmarginal, kärnprimärkapital, utdelningsstopp, skadeår och möjlighet att vägra eller säga upp lån.
- Råvarupriser påverkar branschernas marginaler; bolag kan säkra exponeringen.
- AI-motspelare handlar optioner; Börsposten skriver om optionsaffärer, kreditbetyg och tioårsräntan.
- Nya flikar *Derivat*, *Räntor* och *Fonder*; ordlistan utökad till 154 begrepp och handboken med fem nya kapitel.
- Sparfiler migreras automatiskt till version 3.

### Rättat
- Näringsbetingade poster behåller flaggan vid handel.
- Återköp räknar om ägarandelar, flaggning och kontroll.
- Tvångsinlösen räknar koncernens innehav.
- Styrelserummets reglage följer policyn efter autopilot.
- NORDENINDEX i kurstavlan visar motorns dagsförändring.
- Infokort för bolag i konkurs och tomläge på kartan.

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
