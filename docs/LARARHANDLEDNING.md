# Lärarhandledning – Maktspelet i klassrummet

Maktspelet är en börs- och uppköpssimulator med riktiga nordiska bolag och nordiska regler. Allt som händer efter start är påhittat. Spelet passar på gymnasiet (till exempel Företagsekonomi, Privatekonomi och Samhällskunskap) och på högskolan (finansiering, corporate finance och beteendefinans).

Den här handledningen beskriver två sätt att låta en hel klass spela **samma marknad**:

- **Startkod och resultatfil.** Varje elev spelar i sin egen webbläsare, i sin egen takt, och lämnar in en resultatfil. Du behöver ingen server och inga konton.
- **Live-klassrum.** Alla spelar i samma värld samtidigt via en server på din dator. Eleverna handlar mot varandra, kan lägga bud på samma bolag, och du styr tiden och ser topplistan i realtid. Se [Live-klassrum](#live-klassrum).

## Så fungerar det

1. **Du skapar en startkod** i *Lärarvyn* (startsidan → *Lärarvy*). Koden bestämmer marknaden:
   - startfrö
   - startkapital
   - motspelare och deras svårighet
   - elevernas nivå
   - hur dramatiskt det ska vara
   - hur många år spelet pågår (1–10)
   - eventuellt en modd med egna bolag
2. **Eleverna anger koden** på startsidan under *Klassrumsspel* och klickar *Gå med*. Alla får exakt samma bolag, kurser, händelser och motspelare.
3. **Eleverna spelar.** Raden *Klassrumsspel · slutar år N* syns överst. När tiden är slut stannar spelet.
4. **Eleverna laddar ner resultatet** med *Ladda ner resultat* och lämnar in filen, till exempel i lärplattformen.
5. **Du läser in filerna** i *Lärarvyn*:
   - Skriv in startkoden och välj alla filer på en gång.
   - Varje fil kontrolleras genom att elevens beslut spelas om. Det tar några sekunder per elev.
   - Topplistan visar förmögenhet, avkastning mot NORDENINDEX, karma, tillsynsnivå och antal affärer.
6. **Exportera CSV** för att få topplistan i Excel.

### Statusen i topplistan

| Status | Betyder |
|---|---|
| verifierad | Omspelningen av elevens beslut ger exakt samma resultat som i filen. |
| avviker | Resultatet i filen stämmer inte med omspelningen. Filen kan ha ändrats för hand, eller så saknas beslut i loggen. |
| fel kod | Filen gäller en annan startkod än den du skrev in. |
| ogiltig | Filen är inte en resultatfil, är trasig, har en logg som inte går att spela om, eller saknar modden som koden kräver. |

Spelet är deterministiskt: samma kod och samma beslut ger alltid samma marknad. Därför går resultatet inte att fuska fram genom att ändra i filen. En elev kan däremot ladda om en egen sparfil och ta om ett beslut. Bestäm i förväg om det är tillåtet.

### Egna bolag

Vill du att klassen ska öva på egna eller lokala bolag skapar du en modd (se [MODDAR.md](MODDAR.md)). Välj modden när du skapar startkoden och dela filen med eleverna. De importerar den på startsidan innan de anger koden. Koden innehåller början av moddens kontrollsumma, så fel modd upptäcks direkt. När du skapar koden visas hela kontrollsumman (8 tecken). Spara den: lärarvyn ber om den när du läser in resultaten, så att en elev inte kan lämna in ett resultat från en ändrad modd.

## Live-klassrum

I ett live-klassrum spelar alla i **samma värld samtidigt**. En elevs köp påverkar kursen för de andra, två elever kan tävla om samma bolag, och du bestämmer när tiden går.

### Starta

1. På din dator, i projektmappen: `npm run klassrum`. Kommandot bygger spelet och startar servern i skolans nät (flaggan `--natverk`).
2. Terminalen visar tre saker:
   - **Rumskoden** (sex tecken). Skriv den på tavlan.
   - **Länken för eleverna**, till exempel `http://192.168.1.20:8788/`. Skriv den på tavlan.
   - **Länken till din livevy**, med din lärarnyckel. Den fungerar bara på din egen dator, och nyckeln försvinner ur adressfältet när sidan öppnas, så du kan visa livevyn på projektorn.
3. Eleverna öppnar länken, skriver in rumskoden och sitt namn och klickar *Anslut*. De ser varandra i listan *Spelare i rummet*.
4. När alla har anslutit väljer du startkapital, motspelare och hur dramatiskt det ska vara i livevyn och klickar *Starta spelet*. Elever som kommer senare får ett konto med samma startkapital.

<img src="images/larare-live.png" alt="Lärarens livevy med rumskod, hastighet och en topplista med tre elever" width="100%">

### Under lektionen

- **Tiden:** bara du kan pausa, ändra hastighet och hoppa ett kvartal. Eleverna ser *Värden styr tiden*. Pausa när du vill samla klassen.
- **Topplistan** visar förmögenhet, avkastning mot NORDENINDEX, karma, tillsynsnivå, antal affärer och om eleven är ansluten. Rader där Finansinspektionen har inlett en utredning markeras.
- **Dilemman pausar inte spelet.** Varje elev har fem börsdagar på sig att välja. Annars väljs det lagliga alternativet automatiskt.
- **Lås rummet** när alla har anslutit, så kan ingen ny ansluta.
- **Ta bort spelare** kopplar från en elev, som då inte längre kan handla och inte kan ansluta igen från samma dator. Elevens innehav finns kvar i marknaden.
- **Exportera CSV** ger topplistan i samma format som för resultatfiler.
- En elev som **laddar om sidan** kommer tillbaka till samma plats. Stänger eleven fliken behövs en ny anslutning, och då blir det en ny spelare.
- Varje dator kan ha högst tre spelare i rummet.
- Elever med Windows-programmet `Maktspelet.exe` ansluter på samma sätt. Efter lektionen tar menyn *Maktspelet → Till eget spel* dem tillbaka.

### Nätverk och brandvägg

- Din dator och elevernas datorer måste vara i **samma nätverk**. Gästnätverk stänger ofta av trafik mellan datorer ("klientisolering"). Använd skolans vanliga nät eller en egen router.
- **Windows** frågar första gången om Node.js får ta emot anslutningar. Tillåt det för *privata nätverk*. Servern använder port 8788 (ändra med `--port`).
- Servern svarar bara på datorns egna adresser och bara på sidor som den själv har levererat. Den är inte åtkomlig från internet. Varje elev får en hemlig nyckel, så ingen kan handla i någon annans namn.
- Utan `--natverk` (till exempel `node dist-server/main.js --klassrum`) kan bara den egna datorn ansluta. Det är bra för att prova själv först.

### Om eleverna inte når servern

1. Kontrollera att adressen är exakt den som terminalen visar, med `http://` och portnumret.
2. Öppna länken på din egen dator. Fungerar den där, men inte för eleverna, stoppar nätverket eller brandväggen trafiken.
3. Kontrollera att brandväggen tillåter Node.js på privata nätverk, eller prova en annan port med `--port 8080`.
4. Byt till skolans vanliga nät om ni är på ett gästnät.
5. Har din dator bytt nätverk eller fått en ny adress? Servern märker det själv, men eleverna behöver den nya adressen. Den står under *Nätverk* i datorns inställningar (eller kör `ipconfig` i en terminal).
6. Går det inte alls: använd startkod och resultatfil i stället. Då behövs ingen server.

## Lektionsupplägg

### 1. Gymnasiet – första mötet med börsen (60 minuter)

| Tid | Moment |
|---|---|
| 0–10 min | Introduktion: vad är en aktie, ett börsvärde och ett P/E-tal? Visa ordlistan i spelet. |
| 10–15 min | Dela ut startkoden. Längd: 1 år, nivå *Nybörjare*, 1 motspelare, lugnt. |
| 15–45 min | Eleverna spelar i hastighet 5×. Uppdrag: bygg en portfölj med minst fem bolag i tre branscher. |
| 45–55 min | Eleverna laddar ner resultatet. Du läser in filerna och visar topplistan på tavlan. |
| 55–60 min | Diskussion: varför vann vinnaren? Tur eller strategi? |

### 2. Gymnasiet – risk, belåning och regler (3 × 60 minuter)

1. **Lektion 1:** startkod med 3 år, nivå *Normal* och 2 motspelare. Eleverna spelar det första året och skriver ned varje köp med en motivering.
2. **Lektion 2:** genomgång av belåning, blankning och budplikt. Eleverna fortsätter spela och försöker ta kontroll över ett mindre bolag. Diskutera A- och B-aktier.
3. **Lektion 3:** spelet avslutas. Eleverna lämnar in resultatet och en kort reflektion. Läs in filerna och gå igenom topplistan, både förmögenhet och karma och tillsyn.

### 3. Högskolan – seminarium om kriser och beteende (2–3 timmar)

- **Förberedelse:** startkod med 5–10 år, nivå *Expert*, 4 motspelare och dramatiskt. Eleverna spelar hemma i förväg.
- Under spelet kan historiska kriser slå till, till exempel IT-bubblan, Räntechocken och Finanskrisen. Efter varje kris får eleven tre reflektionsfrågor. Svaren sparas i spelet.
- **Seminariet:**
  - Jämför topplistan med elevernas beteende under *Lärande*: säljer de vinnare för tidigt och köper efter uppgångar?
  - Hur hanterade de räntechocken och fastighetsbolagen?
  - Vem använde smutsiga knep, och vad kostade det i tillsyn och karma?

### 4. Gymnasiet och högskolan – makt utan majoritet (60 minuter)

1. Eleverna köper 25 % av rösterna i ett bolag med A- och B-aktier och jämför röster med kapital på *Ägarkartan*.
2. Inför årsstämman kandiderar de som ordförande. Varför räcker 25 %? Diskutera deltagandet på stämman och varför 30 % utlöser budplikt.
3. Lägg ett lågt bud på ett annat bolag och läs styrelsens besked i Börsposten. Varför får styrelsen inte stoppa budet själv (passivitetsregeln)? Vad gör en vit riddare?
4. Avsluta med greenmail: varför är det förbjudet för ett svenskt bolag att köpa tillbaka en enskild ägares aktier till överpris?

### 5. Gymnasiet och högskolan – robot mot index (2 × 60 minuter)

1. Eleverna startar ett holdingbolag, skjuter till pengar och köper en handelsrobot. Gruppen delas i tre: trendföljare, värdejägare och balanserare.
2. Spela ett år i högsta takt. Läs robotens månadsrapporter och anteckna hur den gick mot Nordenindex.
3. Jämför grupperna. Vilken strategi slog index efter avgifter och skatt? Hur ofta sålde stoppförlusten precis före en uppgång?
4. Diskutera: om en enkel regel slår marknaden, varför gör inte alla likadant? Varför kräver högfrekvenshandel tillstånd men inte en robot som handlar några gånger i veckan?

### 6. Historisk kampanj – en lektion per kapitel (60 minuter var)

Varje kapitel spelas på ungefär en lektion i högsta takt. Eleverna väljer kapitlet under *Nytt spel* och klarar det om de slår NORDENINDEX utan handelsförbud. Avsluta varje lektion med processbetyget under *Lärande*.

| Kapitel | Diskutera efteråt |
| --- | --- |
| Tändsticksimperiet (1929–1932) | Varför litade investerarna på ett imperium som byggde på lån? Vad hade en revisor kunnat se? |
| Räntan 500 procent (1990–1994) | Varför höjde Riksbanken räntan så mycket? Varför förlorade bankens aktieägare även när staten räddade banken? |
| IT-bubblan (1999–2002) | Vad är ett rimligt pris för ett bolag utan vinst? Använd *Värdera bolaget* och jämför med kursen. |
| Finanskrisen (2007–2009) | Varför drabbades bankerna med kortsiktig finansiering först? Hur spred sig krisen till andra branscher? |
| Tvättade miljarder (2019) | När måste ett bolag berätta om dåliga nyheter? Vad händer med förtroendet när det dröjer? |
| Räntechocken (2022–2023) | Räkna räntetäckningsgrad för ett fastighetsbolag. Vilka bolag klarade sig och varför? |
| Noteringsboomen (2025) | Varför går en övertecknad emission ibland ned efter noteringen? Vem tjänar på en noteringsvåg? |

### 7. Grundskolan och gymnasiet – sparläget (40 minuter)

1. Eleverna väljer *Sparläge* och sparar 1 000 kr i månaden i Norden Index.
2. De trycker *Hoppa ett år* tio gånger och antecknar insatt belopp och värde varje år.
3. Hälften av klassen byter till räntefonden efter fem år. Jämför resultaten.
4. Diskutera ränta på ränta, risk och tid: varför spelar det roll när man börjar spara?

### 8. Gymnasiet – skriv ett eget scenario (2 × 60 minuter)

1. Grupperna spelar *Stormen över Västkusten* och beskriver hur startläget, stegen och målet hänger ihop.
2. Varje grupp skriver ett eget scenario om en händelse de har läst om, med tre steg och ett mål. Använd [moddguiden](MODDAR.md).
3. Grupperna byter fil och spelar varandras scenarier. Är målet rimligt? Vilka effekter på räntan, branscherna och bolagen går att motivera?

## Diskussionsfrågor

- Vilken av motspelarna var svårast att möta, och varför? Hur påverkade deras etik dina beslut?
- En robot följer reglerna även när de är dåliga. När är det en fördel, och när är det en nackdel?

- En aktiesplit ger fler aktier men samma värde. Varför gör bolag det ändå?
- Varför kan ett bolag vilja lösa in sina obligationer i förtid, och vem förlorar på det?
- En fusion kräver två tredjedelar av rösterna. Varför är kravet högre än för ett vanligt beslut?

- Vad visste du när du köpte, och vad visste marknaden?
- Varför slog (eller slog inte) din portfölj NORDENINDEX?
- Hur påverkade Riksbankens räntebesked dina bolag?
- Var hög belåning värd risken?
- Vilka regler (flaggning, budplikt och tillsyn) begränsade dig, och varför finns de?
- Var gick gränsen mellan smart och olagligt i spelet? Var går den i verkligheten?

## Bedömningsstöd

Bedöm resonemanget, inte vinsten. Ett bra underlag är:

- en kort loggbok med två till tre motiverade beslut
- svaren på reflektionsfrågorna efter en kris
- en jämförelse mellan den egna avkastningen och index
- processbetyget under *Lärande*, som väger spridning, risk, regler och reflektion

Topplistan är ett bra underlag för diskussion men ett dåligt mått på kunskap. Slumpen spelar stor roll på kort sikt.

## Praktiskt

- Spelet körs i webbläsaren. Inget installeras och inga uppgifter lämnar elevens dator.
- Resultatfilen innehåller elevens namn som det skrevs in, koden och besluten. Låt eleverna använda förnamn eller ett alias.
- Vill ni spela i samma marknad samtidigt, så att eleverna kan köpa aktier av varandra och lägga bud mot varandra, använd [live-klassrum](#live-klassrum). Då körs servern på din dator, och elevernas namn och affärer stannar där.
