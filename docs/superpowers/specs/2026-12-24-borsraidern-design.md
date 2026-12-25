# Börsraidern Norden – designdokument

Datum: 2026-12-24 · Status: godkänd 2026-12-24 · tillägg §12 2026-12-24

## 1. Syfte
En svensk, webbläsarbaserad finanssimulator i 3D med samma djup och typ av simulering som Wall Street Raider, men byggd på den **nordiska marknaden** med **riktiga noterade bolag** och **nordiska regler**. Primärt syfte: **utbildning** – lära sig hur marknaden, bolagsfinansiering, uppköp, derivat och skatt fungerar, genom att spela.

## 2. Mål
- Realism före spelighet: kurser drivs av fundamenta, ränta, konjunktur, bransch och nyheter.
- Alla Wall Street Raider-system finns, översatta till nordiska förhållanden (se §5).
- Två lägen: **Spelläge** (mål) och **Sandlåda** (oändligt).
- Fungerar helt offline i webbläsaren.
- Pedagogik inbyggd: ordlista/förklaringar på varje begrepp.

## 3. Icke-mål
- Livedata eller koppling till riktiga börser/mäklare.
- Onlinemultiplayer (v1).
- Investeringsråd – spelet är en simulering.

## 4. Anti-mål (misslyckande även om det "fungerar")
- Ett arkadspel där kurser rör sig slumpmässigt utan ekonomisk logik.
- Påhittade skandaler som pekar ut riktiga bolag som om de vore sanna.
- Regler som är fel jämfört med verkligheten utan att det markeras.

## 5. Funktioner (paritet med Wall Street Raider, nordisk översättning)

### 5.1 Marknad och bolag
- Marknader: Nasdaq Stockholm, Helsingfors, Köpenhamn, Island, Oslo Børs/Euronext Oslo samt tillväxtlistor (First North, Euronext Growth Oslo).
- Riktiga bolag med bransch, A-/B-aktier (röstvärde), antal aktier, ungefärligt börsvärde, omsättning, rörelseresultat, skuld, utdelning. Data är statiska ögonblicksvärden från "nu" (2025–2026), märkta som ungefärliga.
- **Bolagslista (beslut 2026-12-24):** byggs ur Claudes kunskap, ca 400–600 kända nordiska bolag (huvudlistor + kända tillväxtbolag). Där fakta saknas används **realistiska men fiktiva siffror** baserade på bransch och storlek; varje bolag har fältet `datakvalitet` (`känd` / `uppskattad` / `fiktiv`) som visas i spelet.
- Småbolag på tillväxtlistor: billiga, illikvida, volatila; kan få investeringskapital (nyemission, riskkapital) och växa till storbolag eller gå i konkurs. Kan användas som skal (omvänt förvärv), plattform för förvärv m.m.
- Spelaren kan grunda egna bolag (startup → privat placering → IPO på First North → listbyte till huvudlista).
- Valutor: SEK (bas), NOK, DKK, EUR, ISK med rörliga växelkurser.
- Allt som händer efter start är simulerat (tydlig märkning i spelet).

### 5.2 Ekonomimodell
- Makro per land: BNP-tillväxt, inflation, styrränta (Riksbanken, Norges Bank, Nationalbanken, ECB), konjunkturcykel, råvarupriser (olja, guld, silver, koppar, trä, el, vete).
- Bolagsmodell: intäkter ← efterfrågan i branschen × marknadsandel; kostnader, FoU, marknadsföring, investeringar, avskrivningar, räntekostnad, skatt → resultat, kassaflöde, balansräkning.
- Kursbildning: värdering (P/E, EV/EBIT, direktavkastning mot ränta) + förväntningar + sentiment/nyheter + likviditet. Orderbok förenklad med likviditetspåslag (spread/slippage större i småbolag).
- Kvartalsrapporter, årsstämmor, utdelningar.
- Kassaflödesprognoser: 3 mån för bolag, 12 mån för spelare, med varning för likviditetskris.

### 5.3 Spelarroller
- Privatinvesterare, raider, storägare, styrelseordförande, VD (lön, optioner, bonus kopplad till resultat).
- Fondförvaltare: förvalta fond/ETF, få prestationsarvode, kan sparkas vid dåliga resultat.
- Bankägare: styr bank/försäkringsbolag – utlåningspolicy, allokering (kassa, obligationer, konsumentlån, bolån, företagslån, högriskpapper), kan vägra eller säga upp lån till konkurrenter.

### 5.4 Ägande och konton
- ISK: schablonskatt (2026: statslåneränta 30 nov + 1 pe, × 30 %, skattefri grundnivå 300 000 kr).
- AF-konto/depå: 30 % skatt på kapitalvinst och utdelning, kvittningsregler.
- Holdingbolag (eget aktiebolag): bolagsskatt 20,6 %; skattefri utdelning och kapitalvinst på näringsbetingade andelar; koncernbidrag; förenklat 3:12-uttag till ägaren.
- Kedjor av bolag (holding → dotterbolag → noterade innehav), dolt/indirekt ägande räknas ändå för flaggning och budplikt (närstående/samverkan).

### 5.5 Handel och instrument
- Aktier (köp, sälj, blankning med lånekostnad), marginallån med belåningsgrad och tvångsförsäljning.
- Fonder/ETF: index, sektor, räntefonder, hävstång (bull/bear ×3).
- Obligationer: stats-, bostads- och företagsobligationer, högavkastande, konvertibler; bolag kan emittera.
- Derivat: köp- och säljoptioner (Black–Scholes-prissättning), optionsterminal med färdiga strategier (straddle, strangle, bull/bear-spread, kalenderspread, butterfly, covered call, protective put); index-, råvaru- och valutaterminer; ränteswappar.
- Krypto (Bitcoin, Ethereum) spot och terminer.
- Fysiska råvaror (lagring med kostnad) för icke-bankbolag.
- Kursbevakning och larm, grafer, sök/screener, "Vem äger vad".

### 5.6 Företagsaffärer
- Offentliga uppköpserbjudanden: kontant, aktier eller blandat; acceptansvillkor; konkurrerande bud/budstrid; vit riddare; greenmail (återköp till överpris).
- LBO, fusioner, avknoppningar (spin-off), likvidation, nyemission (företrädes- och riktad), återköp, utdelningspolitik, listbyte/avnotering.
- Bolagsstyrning: styrelseplatser via röstandel, byta VD, varsel (LAS-kostnader/tid), omstrukturering, sälja tillgångar, FoU/marknadsbudget, resultatmanipulation via reserver (med upptäcktsrisk).
- Autopilot för bolag man kontrollerar; spelaren behåller stora beslut.

### 5.7 Regler per land (förenklade men korrekta)
| Regel | Sverige | Finland | Danmark | Norge |
|---|---|---|---|---|
| Budplikt | 30 % av rösterna | 30 % och 50 % | kontroll, normalt ⅓ | över ⅓ (upprepas vid 40 % och 50 %) |
| Tvångsinlösen | över 90 % | över 90 % | över 90 % | över 90 % |
| Flaggning | 5, 10, 15, 20, 25, 30, 50, 66⅔, 90 % | motsv. | motsv. | 5, 10, 15, 20, 25, ⅓, 50, ⅔, 90 % |
- Tillsyn: Finansinspektionen (SE), Finanssivalvonta (FI), Finanstilsynet (DK, NO), Aktiemarknadsnämnden; konkurrensmyndigheter + EU-kommissionen (kan stoppa/kräva avyttringar); Skatteverket m.fl.
- Marknadsmissbruk (MAR): insiderhandel och kursmanipulation – möjligt via "fuskmeny", med upptäcktsrisk, böter, näringsförbud, fängelse (= förlorat spel i spelläge).
- Blankningsrapportering (0,5 %).
- Inställning "rövarbaronläge": stäng av konkurrensregler.
- Alla regelvärden ligger i en konfigfil med källa och datum, så de kan uppdateras.

### 5.8 Händelser
- Makro: räntebesked, recession, inflationschock, valutakris, råvaruchock, pandemi, svarta svanar, naturkatastrofer.
- Bransch: regleringar, teknikskiften, strejker/konflikter med fack, miljökrav.
- Bolag (för riktiga bolag hålls händelser neutrala och generiska, t.ex. "order vinner/förlorar", "produktåterkallelse i branschen"; bolag spelaren kontrollerar kan få specifika händelser).
- Etiska dilemman med "karma": oetiska val ger snabb vinst men ökar risken för allvarliga följder. Kan stängas av.
- Datorstyrda motspelare (upp till 4): olika stilar (värdeinvesterare, raider, kortsiktig spekulant, industriell ägare); utnyttjar svaghet – stryper kredit, säger upp lån, stämmer, lägger konkurrerande bud.

### 5.9 Lägen
- **Spelläge**: välj mål – (a) kontrollera 50 % av total börsvärde i Norden, (b) högst nettoförmögenhet efter 10 år, (c) eget mål. Spelet kan fortsätta efter målet.
- **Sandlåda**: oändlig tid; inställningar för startkapital, antal/svårighet på motspelare, händelsefrekvens, regler på/av, startår/makroläge.

### 5.10 Gränssnitt och grafik
- 3D-vy (Three.js): stiliserad nordisk stadssiluett per marknad (Stockholm, Helsingfors, Köpenhamn, Oslo, Reykjavik); ett torn per bolag, höjd = börsvärde, färg = bransch, spelarens kontrollerade bolag i spelarens färg; animationer vid övertagande (kran + flagga), konkurs (rivning), IPO (nytt torn växer), krasch/rally (väder/ljus).
- Handelsterminal (2D): kursgrafer, orderformulär, portfölj, optionsterminal, screener, "Vem äger vad", bolagsrapporter, nyhetsflöde och rullande ticker.
- Ordlista och "Förklara"-knappar på alla begrepp (utbildningssyfte).
- Språk: svenska.

### 5.11 Tid
- Simulerade börsdagar med hastighetsreglage (paus, 1×, 5×, 20×, hoppa till nästa kvartal). Kvartalsrapporter och årsbokslut på sina datum.

### 5.12 Sparning
- Lokalt i webbläsaren (IndexedDB), flera sparplatser, export/import av sparfil.

## 6. Begränsningar
- Ingen livedata; bolagsdata är ungefärliga ögonblicksvärden och får fel med tiden.
- Riktiga bolagsnamn används; spelet märks tydligt som simulering och utbildning.
- Ska prestera med ~1 000–1 500 bolag i webbläsaren (simulering i Web Worker).

## 7. Alternativ som övervägdes
1. **Webbapp: Vite + TypeScript + Three.js, motor i Web Worker** – vald. Offline, ingen server, motorn separat från grafik och testbar.
2. .NET-backend + webbklient – stöder multiplayer senare, men kräver server för att spela.
3. En enda HTML-sida – för liten för en djup simulator.

## 8. Arkitektur (byggarens utgångspunkt)
- `src/engine/` – ren TypeScript, deterministisk med seed: makro, bolag, kursbildning, instrument, regler, skatt, AI-motspelare, händelser. Enhetstester (Vitest).
- `src/data/` – bolag (JSON per marknad), regelkonfig, händelsemallar, ordlista.
- `src/ui/` – 2D-terminal (ramverk: byggarens val, t.ex. Preact/React).
- `src/scene/` – Three.js-stad.
- `src/save/` – IndexedDB.

## 9. Etapper
1. **v0.1 (klar):** motor, aktiehandel, ISK/AF, belåning, blankning, flaggning, budplikt, uppköp och tvångsinlösen, AI-motspelare, händelser, båda lägena, sparning, 3D-stad + terminal.
2. **v0.2 – Koncerner och bolagsstyrning** (se §12): styrelserum för bolag spelaren kontrollerar, eget holdingbolag, bolag som köper aktier och lägger bud (koncerner), autopilot, plus rättning av mindre fel från granskningen av v0.1.
3. **v0.3 – Börsposten (klar):** tidning, bildvy och stadskartor ersätter 3D-staden; nyhetsremsa och kurstavla.
4. **v0.4 – Instrument och banker (klar)** (se §13): optioner och optionsterminal, obligationer och konvertibler, index-, råvaru- och valutaterminer, fonder/ETF och kontroll över banker och försäkringsbolag.
5. **v0.5 – Kapitalmarknad, etik och ny tid (klar)** (se §14): börsintroduktioner och startups, nyemissioner, LBO, avknoppningar, likvidation, konkurrensprövning, spelaren som VD (lön, optioner, bonus), dolda reserver och karma/etiska dilemman, krypto och fysiska råvaror.

## 10. Lämnat till byggaren
Exakta formler för kursbildning och efterfrågan, UI-ramverk, visuell stil i detalj, balansering av svårighetsgrad.

## 11. Öppna frågor
- Inga. (Bolagslista avgjord, se §5.1.)

## 12. Etapp 2 – Koncerner och bolagsstyrning

Tillägg 2026-12-24 på användarens önskan: när spelaren kontrollerar ett bolag ska man kunna styra det, i likhet med Wall Street Raider (utdelningar, varsel och omstrukturering, sälja tillgångar, sparka ledningen, FoU- och marknadsbudget, autopilot).

### 12.1 Styrelserummet
Tillgängligt för bolag där spelaren (direkt eller via koncern) har över 50 % av rösterna. Åtgärder:
- **Utdelningspolicy**: utdelningsandel 0–100 % av vinsten; **extrautdelning** per aktie (betalas till alla aktieägare pro rata).
- **Återköp**: bolaget köper egna aktier på börsen (inom dagslikviditeten, med kurspåverkan) och makulerar dem.
- **FoU-budget** och **marknadsföringsbudget** i % av omsättningen. Kostnaden belastar rörelseresultatet direkt; effekten på tillväxt och marginal kommer med eftersläpning (FoU långsamt, marknadsföring snabbare). Att skära ned höjer vinsten nu men sänker tillväxten senare.
- **Kostnadsprogram/varsel** (litet eller stort): engångskostnad (LAS, avvecklingskostnader), marginalförbättring efter ca ett halvår, risk för konflikt med facket.
- **Byt VD**: internrekrytering (billig) eller extern stjärn-VD (dyr, högre förväntad skicklighet). VD:ns skicklighet påverkar marginal och tillväxt; avgångsvederlag kostar.
- **Avyttra affärsområde** (10–50 %): omsättning och resultat minskar, kassan ökar med försäljningslikviden.
- **Låna/amortera** i bolaget, med kovenant: nettoskuld/EBIT högst 4.
- **Investeringskonto**: flytta bolagets kassa till ett konto där bolaget kan köpa aktier och lägga bud (koncern).
- **Autopilot**: bolaget sköts av regler (budgetar nära branschnormal, utdelning efter vinst, sänkt utdelning vid hög skuld).

### 12.2 Koncerner och holdingbolag
- Bolag spelaren kontrollerar kan äga aktier i andra bolag; innehav via kontrollerade bolag räknas ihop för flaggning, budplikt och kontroll.
- Bolagets investeringskonto ingår i bolagets värdering (verkligt värde).
- Spelaren kan grunda ett **eget holdingbolag** (aktiekapital 25 000 kr). Pengar in som aktieägartillskott (skattefritt), ut som utdelning till spelaren enligt förenklade 3:12-regler 2026: 20 % upp till grundbeloppet 322 400 kr per år, därefter 50 % (tjänstebeskattning, förenklad) upp till 90 inkomstbasbelopp, därefter 30 %.
- Holdingbolag och koncernbolag betalar 20,6 % bolagsskatt på vinster och utdelningar från kapitalplaceringsandelar; **näringsbetingade andelar** (minst 10 % av rösterna i ett noterat bolag) är skattefria.
- AI-kontrollerade bolag sköts med autopilot.

### 12.3 Rättningar från granskningen av v0.1
Säkerhetskontroll vid blankningsorder, golv 1,25 % för ISK-schablonintäkt, begränsad buddhistorik i långa spel, kontrollägare uppdateras när en AI säljer in i ett bud, inlåningsränta på kontanter (styrränta − 1 pe, lägst 0).

## 13. Etapp 4 – Instrument och banker (v0.4)

**Syfte:** lära spelaren hur derivat och räntebärande papper prissätts och används för att spekulera, säkra och finansiera uppköp – på nordiska villkor.

### 13.1 Optioner
- Standardiserade aktieoptioner på bolag i Large Cap och de 30 största i Mid Cap, plus indexoption på NORDENINDEX.
- Lösen: tredje fredagen varje månad (spelkalendern), löptider 1, 3, 6 och 12 månader. Lösenpriser i steg runt aktuell kurs (±30 %).
- Kontrakt om 100 aktier. Aktieoptioner löses fysiskt (aktier levereras), indexoptionen kontant – som på Nasdaq Stockholm.
- Pris med Black–Scholes (europeisk, utdelningsjusterad). Volatilitet = bolagets historiska volatilitet × händelsepåslag. Ränta = landets styrränta.
- Köpa: AF eller ISK. Utfärda (sälja): bara AF, med säkerhetskrav (förenklat: 20 % av underliggande värde + optionens marknadsvärde). Säkerhetsbrist ger marginalkrav som för belåning.
- Skatt: AF 30 % på vinst vid stängning/lösen/förfall; ISK schablon.
- Optionsterminal: kedja (call/put × lösenpriser × löptider), grekerna (delta, gamma, theta, vega) och färdiga strategier: covered call, protective put, straddle, strangle, bull/bear-spread, butterfly, kalenderspread. Diagram över vinst/förlust vid förfall.
- AI-motspelare: raidern kan köpa köpoptioner inför bud; en försiktig AI kan köpa skyddande säljoptioner.
- Regler: optioner ger inga röster. Delta räknas inte mot budplikt, men flaggning för finansiella instrument följer förenklat svensk praxis (aktier + köpoptioner med fysisk leverans ≥ 5 %).

### 13.2 Obligationer
- Statsobligationer per land (2, 5, 10 år), svenska bostadsobligationer (säkerställda) och företagsobligationer för bolag med skuld.
- Pris = diskonterade kupongflöden. Ränta = styrränta + löptidspremie + kreditspread efter bolagets skuldsättning (nettoskuld/EBIT) och bransch. Högavkastande när spreaden > 4 %.
- Kupong en gång per år. Konkurs ger återvinning (förenklat 40 %).
- Konvertibler: obligation + rätt att byta till aktier till konverteringskurs; prissätts som obligation + köpoption.
- Bolagsemission: i styrelserummet kan ett kontrollerat bolag emittera obligationer eller konvertibler för att finansiera förvärv (ersätter delvis banklån). Kovenanten nettoskuld ≤ 4 × EBIT gäller fortfarande.
- Skatt: AF 30 % på ränta och vinst; ISK schablon.

### 13.3 Terminer
- Indexterminer på NORDENINDEX, råvaruterminer (Brent, guld, koppar, el, lax) och valutaterminer (EUR, NOK, DKK, USD mot SEK).
- Pris = spot × e^((r − y)·t) (cost of carry). Kvartalsvisa förfall, kontantavräkning, daglig marknadsvärdering.
- Initial marginal 10 % (råvaror 15 %); daglig vinst/förlust bokas mot AF-kontot. Säkerhetsbrist ger marginalkrav.
- Bolag i styrelserummet kan säkra råvaru- och valutarisk med terminer (sänker resultatsvängningar, kostar vid motsatt rörelse).

### 13.4 Fonder och ETF
- Indexfonder (Norden, per land), sektorfonder, räntefond (statsobligationer) och hävstångs-ETF (bull/bear ×3 på NORDENINDEX med daglig ombalansering, så att värdet urholkas i sidledes marknad).
- Pris = NAV ± liten spread, avgift per år (0,2–1,5 %). Kan köpas på ISK och AF.
- Spelaren kan starta en egen fond: förvaltar sparares kapital, får avgift och prestationsarvode, sparare tar ut pengar efter svag avkastning. Fonden får inte äga mer än 10 % i ett bolag (UCITS-regel, förenklad).

### 13.5 Banker och försäkringsbolag
- När spelaren kontrollerar en bank eller ett försäkringsbolag visar styrelserummet en balansräkning: kassa, statsobligationer, bolån, konsumentlån, företagslån, högriskpapper; inlåning och eget kapital.
- Spelaren väljer allokering och utlåningsränta. Kreditförluster följer konjunkturen och risknivån. Kapitalkrav: kärnprimärkapital ≥ 10 % av riskvägda tillgångar, annars ingriper Finansinspektionen (förbud mot utdelning, tvingad nyemission i v0.5).
- En kontrollerad bank kan låna ut till spelarens bolag eller vägra/säga upp lån till motspelarnas bolag. Försäkringsbolag får skadehändelser (stormar, översvämningar) och placerar premier.
- Spelarens banklån får räntan från en bank; AI-motspelare kan försöka köpa banken som finansierar dig.

### 13.6 Gränssnitt och lärande
- Nya flikar: *Derivat* (optionsterminal och terminer), *Räntor* (obligationer och avkastningskurva) och *Fonder*. Bankens balansräkning visas i styrelserummet.
- Ordlistan utökas (minst 25 begrepp: lösenpris, delta, implicit volatilitet, kupong, duration, kreditspread …). Ordlistan utökas till minst 50 nya begrepp. Handboken får kapitlen *Optioner*, *Obligationer*, *Terminer*, *Fonder* och *Banker*.
- Börsposten skriver om räntor, kreditbetyg och stora optionsaffärer.

### 13.7 Icke-mål i v0.4
- Amerikanska optioner, OTC-derivat och ränteswappar.
- Krypto, fysiska råvaror och nyemissioner (v0.5).
- Exakt SPAN-marginal och exakta svenska flaggningsregler för instrument.

### 13.8 Rättningar från tidigare granskningar
- naring-flaggan behålls vid handel, återköp anropar afterTrade, tvångsinlösen räknar koncerninnehav, styrelserummets reglage synkas efter autopilot.
- Indexets dagsförändring från motorn, infokort för konkursade bolag, tomläge på kartan.

### 13.9 Approaches
1. Optioner och obligationer nu, resten senare: mindre release.
2. **Alla instrument på en gång (vald av användaren):** en stor release; byggs i delsteg med commits per instrument (optioner → obligationer → terminer → fonder → banker → UI → dokumentation) så att arbetet går att återuppta.
3. Bara optioner: snabbast men tunt.

## 14. Etapp 5 – Kapitalmarknad, etik och ny tid (v0.5)

**Syfte:** spelaren ska kunna bygga bolag från start till börs, finansiera och strukturera om dem som på riktigt, möta etiska val med konsekvenser – och hinna läsa marknaden i lugn takt.

Beslut från användaren: allt i en release; tidsändringen ingår i v0.5; hastigheter 1×/5×/20× börsdagar per minut; kurser rör sig under dagen.

### 14.1 Tid och intradag
- 1× = 1 börsdag per minut, 5× = 5, 20× = 20 börsdagar per minut. Ett spelår tar 4 timmar på 1×. *Nästa kvartal* hoppar som förut.
- Börsdagen visas som en klocka 09:00–17:30. Dagens nyheter, AI-beslut och stängningskurs räknas fram när dagen öppnar; under dagen rör sig kurserna längs en deterministisk Brownsk brygga från gårdagens stängning till dagens stängning (små rörelser fyra gånger per sekund).
- Order under dagen genomförs till aktuell intradagskurs. Paus stoppar klockan mitt i dagen.
- Sparning mitt på dagen: vid laddning börjar dagen om från stängningskursen.

### 14.2 Startups och börsintroduktioner
- En pool av fiktiva onoterade tillväxtbolag (cirka 20 vid start, nya varje år) med finansieringsrundor (seed, serie A, B, C). Spelaren kan investera i en runda; andelen är illikvid och värderas till senaste rundans pris.
- Varje kvartal: framgång (ny runda till högre värdering), stillastående eller misslyckande (nedskrivning till noll). Lyckade bolag noteras på First North eller Small Cap efter två till sex år.
- Börsintroduktion (IPO): teckningskurs ≈ 85 % av verkligt värde, tilldelning om intresset överstiger erbjudandet, första handelsdagens kursrörelse slumpas efter stämning. Spelaren kan teckna i alla IPO:er och kan notera om ett avnoterat bolag hen kontrollerar (sälja en andel till marknaden).

### 14.3 Nyemission
- Företrädesemission: alla aktieägare får teckningsrätter i proportion till innehavet; teckningskurs med rabatt. Spelaren tecknar eller säljer rätterna (automatiskt teoretiskt värde). Antalet aktier ökar, kassan stärks.
- Riktad emission: kräver två tredjedelar av rösterna (stämmobeslut, förenklat) och nyemitterade aktier till en vald köpare; spädning för övriga.
- Bolag i kris (AI-ägda) gör räddningsemissioner innan konkurs.

### 14.4 LBO
- Ett bud kan finansieras med förvärvslån upp till 5 × målbolagets rörelseresultat. Efter tvångsinlösen flyttas lånet ned i målbolaget (målbolagets skuld ökar, köparens lån minskar). Lyckas inte inlösen ligger lånet kvar hos köparen.

### 14.5 Avknoppning och likvidation
- Avknoppning: ett kontrollerat bolag delar ut en verksamhetsandel som ett nytt noterat bolag; aktierna delas ut till aktieägarna i proportion till innehavet.
- Likvidation: tillgångarna säljs till 85 % av bokfört värde, skulder betalas och resten delas ut till aktieägarna; bolaget upphör.

### 14.6 Konkurrensprövning
- Uppköp där köparens koncern redan kontrollerar bolag i samma bransch och land prövas av Konkurrensverket (sammanlagd omsättningsandel i branschen > 40 %): utredning 30 börsdagar, därefter godkänt, godkänt med villkor (avyttring) eller förbjudet. Kan stängas av på startskärmen.

### 14.7 Spelaren som VD
- I ett kontrollerat bolag kan spelaren utse sig själv till VD: lön (skattas som tjänst, förenklat 52 % över 643 100 kr), bonus kopplad till resultatförbättring och personaloptioner (köpoptioner på tre år). Spelarens VD-skicklighet stiger av goda år och sjunker av dåliga.

### 14.8 Dolda reserver, karma och etiska dilemman
- Dolda reserver: kontrollerade bolag kan jämna ut rapporterat resultat. Ökar risken för revisionsanmärkning; upptäckt ger böter, kursras och sämre karma.
- Karma −100…100 påverkar: sannolikhet för granskningar, aktieägares vilja att acceptera bud, bankers kreditvilja och Börspostens ton.
- Etiska dilemman dyker upp några gånger per år som val med konsekvenser (insiderinformation, miljöutsläpp, nedläggning av fabrik, mutor i export, vilseledande prospekt). Olagliga val leder till utredning av Ekobrottsmyndigheten och Finansinspektionen med böter och i värsta fall näringsförbud (spelaren kan inte vara VD eller styra bolag under en period). Spelet pausas medan spelaren väljer.

### 14.9 Krypto och fysiska råvaror
- Bitcoin och Ethereum: spot (bara AF-konto) och terminer. Hög volatilitet och krascher. Skatt 30 % på vinst.
- Fysiska råvaror (olja, guld, koppar) för icke-finansiella kontrollerade bolag och holdingbolag: lager värderas till spot, lagringskostnad per år (olja 6 %, koppar 3 %, guld 0,5 %).

### 14.10 Gränssnitt och lärande
- Klocka i tidningshuvudet. Ny flik *Kapitalmarknad*: IPO-kalender, startups och rundor. Styrelserummet: nyemission, LBO-finansiering i budformuläret, avknoppning, likvidation, VD-roll, dolda reserver, råvarulager. Krypto i *Derivat*. Dilemman i en dialog. Karma visas i portföljen.
- Ordlistan utökas med minst 40 begrepp; handboken med kapitlen *Tid*, *Startups och börsintroduktioner*, *Nyemission, LBO, avknoppning och likvidation*, *Konkurrensprövning*, *Spelaren som VD*, *Etik och karma*, *Krypto och råvaror*.

### 14.11 Icke-mål
- Riktiga personer, riktiga brott hos riktiga bolag (skandaler drabbar bara spelarens egna bolag eller fiktiva startups), exakt prospektlagstiftning, intradagshandel för AI.

### 14.12 Approaches
1. Intradag som visuell interpolation utan påverkan på order: enklast men order till "fel" pris.
2. **Brygga mot förberäknad stängning, order till intradagskurs (vald):** konsekvent, deterministiskt, liten motorändring.
3. Full intradagssimulering med orderbok: realistiskt men tungt för 435 bolag i webbläsaren.
