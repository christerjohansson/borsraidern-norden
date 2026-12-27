# Lärarhandledning – Börsraidern Norden i klassrummet

Börsraidern Norden är en börs- och uppköpssimulator med riktiga nordiska bolag och nordiska regler. Allt som händer efter start är påhittat. Spelet passar på gymnasiet (till exempel Företagsekonomi, Privatekonomi och Samhällskunskap) och på högskolan (finansiering, corporate finance och beteendefinans).

Den här handledningen beskriver hur du låter en hel klass spela **samma marknad** och sedan jämför resultaten. Du behöver ingen server och inga konton.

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

## Diskussionsfrågor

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

Topplistan är ett bra underlag för diskussion men ett dåligt mått på kunskap. Slumpen spelar stor roll på kort sikt.

## Praktiskt

- Spelet körs i webbläsaren. Inget installeras och inga uppgifter lämnar elevens dator.
- Resultatfilen innehåller elevens namn som det skrevs in, koden och besluten. Låt eleverna använda förnamn eller ett alias.
- Behöver ni spela i samma marknad samtidigt, så att eleverna kan köpa aktier av varandra och lägga bud mot varandra, kommer det i version 0.9 med en server i skolans nät.
