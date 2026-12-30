# Bildprompter för Maktspelet

Prompter för att ta fram tidningens bilder och motspelarnas porträtt med NanoBanana. Filen fylls på efter hand. När en bild är klar läggs den i `src/assets/img/` med filnamnet nedan – mer behövs inte.

## Så används filen

1. Kopiera **stilblocket** och klistra in det först.
2. Lägg till **formatraden** och sedan bildens **motiv**.
3. Spara som JPG, 1400 px bred, med filnamnet `src/assets/img/<id>.jpg`. Spelet hittar bilden automatiskt vid nästa bygge; saknas den visas en reservbild.

Prompterna är skrivna på engelska eftersom bildmodeller följer stilinstruktioner säkrast på engelska. Rubriker och förklaringar är på svenska.

### Stilblock (samma för alla bilder)

```
Vintage mid-century newspaper illustration in the style of a 1950s steel engraving: fine pen-and-ink linework, dense crosshatching and stippling, sepia-brown ink on warm cream paper with subtle paper grain. Realistic proportions, Scandinavian setting and people, period clothing (suits, hats, dresses, overalls). One clear focal point, balanced composition, main subject kept in the centre with breathing room at the edges. Monochrome sepia only, no colour, no photographic look. No readable text: signs, documents, screens and boards are blank or show only abstract marks. No logos, no brand names, no real people, no watermark.
```

Moderna ämnen (AI, datorer, krypto, vindkraft, it-attacker) ritas **retrofuturistiskt**, som raketen i `teamet.jpg`: 50-talets syn på framtiden.

### Format

| Format | Formatrad | Export | Används till |
| --- | --- | --- | --- |
| Standard | `Landscape, aspect ratio 3:2.` | 1400 × 933 | Alla nyhetsbilder. Huvudmotivet i mitten, eftersom spalterna beskär till 4:3. |
| Banner | `Wide panoramic banner, aspect ratio 3:1.` | 1400 × 466 | Särskilda sidor (välkommen, årsskifte, spelets slut) |

### Mall för en ny bild

```
[Stilblock]
Landscape, aspect ratio 3:2.
Subject: <vad som händer, vem, var>. Mood: <stämning>. Foreground: <detalj>. Background: <miljö>.
```

## Status

| Id | Fil | Status |
| --- | --- | --- |
| teamet | `teamet.jpg` | Klar |
| valvet | `valvet.jpg` | Klar |
| taget | `taget.jpg` (banner) | Klar |
| Avsnitt A: borsgolv, fabrik, hamn, plattform, labb, stad | `<id>.jpg` | Klar (de kodritade bilderna används bara om en fil saknas) |
| Avsnitt B: telekom, it, spel, detaljhandel, livsmedel, bygg, skog, forsvar, transport, media, energi, fordon, gruva, forsakring | `<id>.jpg` | Klar (`gruva.jpg` levererades stående och är beskuren till 3:2) |
| Avsnitt C och D | `<id>.jpg` | Klara (41 bilder) |
| Avsnitt E och framåt | – | Ej påbörjade |
| Avsnitt I: porträtt av motspelarna | `src/assets/portratt/<id>.jpg` | 3 av 12 klara (baronessan, norrsken, sixten). Saknade porträtt visas som en platshållare med ikon. Porträtten skalas ned till 512 × 512. |

Bilder som levereras större än 1400 px skalas ned till 1400 × 933 (JPG, kvalitet 82). Originalen sparas i `bildoriginal/`, som inte versionshanteras.

---

## A. Ersätter de kodritade bilderna

### borsgolv – Börsgolvet
Används för: rapporter, analytiker, index, standardbild.
```
Subject: a bustling 1950s stock exchange trading floor in Stockholm, brokers in suits shouting and raising hands, a huge mechanical quotation board with flip panels showing only abstract marks, ticker tape curling across the floor, tall arched windows with beams of light. Mood: energetic, noisy.
```

### fabrik – Verkstadsindustri
Används för: order, fabrik, verkstad, industri, elpris; branscherna verkstad, råvaror, skog, bygg.
```
Subject: a large Swedish engineering works, workers in overalls at lathes, a gantry crane lifting a turbine part, sparks and steam, tall brick chimneys visible through high factory windows. Mood: busy, proud.
```

### hamn – Hamnen
Används för: frakt, rederi, sjöfart; branschen sjöfart.
```
Subject: a busy Nordic harbour, a cargo steamship being loaded by tall dockside cranes, stevedores handling crates and timber, gulls overhead, brick warehouses along the quay. Mood: industrious.
```

### plattform – Oljeplattformen
Används för: olja, gas, Nordsjön; branscherna olja och energi.
```
Subject: an offshore oil platform in a stormy North Sea, waves crashing against the steel legs, a supply ship alongside, workers in oilskins crossing a gangway. Mood: dramatic, windswept.
```

### labb – Laboratoriet
Används för: läkemedel, forskning, medicin; branscherna läkemedel, medtech, hälsovård.
```
Subject: a pharmaceutical research laboratory, scientists in white coats at microscopes, glass flasks and test tubes, a chalkboard covered in abstract molecular diagrams. Mood: focused, hopeful.
```

### stad – Stadens hjärta
Används för: branschen fastighet.
```
Subject: a Nordic capital skyline at dawn, church spires and copper roofs beside new modernist office blocks, a waterfront, trams and pedestrians in the foreground. Mood: calm, prosperous.
```

---

## B. Branscher

### telekom – Telekom
Används för: priskrig inom mobiltelefoni; branschen telekom.
```
Subject: a row of telephone switchboard operators plugging cables, through the window a tall retro-futuristic radio mast. Mood: humming, connected.
```

### it – Datorhallen
Används för: branschen it.
```
Subject: engineers in shirts and ties around a room-sized retro-futuristic computer with rows of blinking lamps, reels of magnetic tape and stacks of punched cards. Mood: curious, pioneering.
```

### spel – Spel och nöje
Används för: spelreglering, spelbranschen; branschen spel.
```
Subject: an elegant gaming parlour, a roulette wheel and a retro-futuristic arcade cabinet, players leaning in, a croupier in a waistcoat. Mood: thrilling, a little risky.
```

### detaljhandel – Varuhuset
Används för: julhandel, konsumtion; branscherna detaljhandel och konsument.
```
Subject: a grand department store at Christmas, shoppers carrying wrapped parcels, shop assistants behind glass counters, garlands and a tall decorated tree. Mood: festive, crowded.
```

### livsmedel – Laxodlingen
Används för: laxpris, grundränteskatt på havsbruk; branschen livsmedel.
```
Subject: a salmon farm in a steep Norwegian fjord, fishermen in sweaters hauling a net full of salmon onto a wooden boat, round net pens in the water. Mood: fresh, rugged.
```

### bygg – Byggarbetsplatsen
Används för: bostadsbyggande; branschen bygg.
```
Subject: a construction site with scaffolding around new apartment blocks, tower cranes, builders carrying bricks, a foreman reading a blueprint. Mood: optimistic, growing.
```

### skog – Skogen
Används för: massapris; branschen skog.
```
Subject: lumberjacks felling pine trees, logs floating down a river towards a pulp mill with a smoking chimney. Mood: vast, natural.
```

### forsvar – Försvarsindustrin
Används för: försvarsbudgetar; branschen försvar.
```
Subject: an aircraft hangar where engineers with blueprints stand beside a sleek jet fighter under construction, a naval vessel visible through the open doors. Mood: serious, precise.
```

### transport – Godsterminalen
Används för: branschen transport.
```
Subject: a busy freight terminal, lorries backing up to loading bays, workers moving pallets, a freight train in the background. Mood: efficient, on the move.
```

### media – Tryckeriet
Används för: branschen media.
```
Subject: a newspaper printing hall at night, huge rotary presses with paper rolling through, printers in aprons checking fresh blank front pages. Mood: urgent, inky.
```

### energi – Vattenkraft och vind
Används för: grön omställning, vindkraft; branschen energi.
```
Subject: a massive hydropower dam in a northern valley, retro-futuristic wind turbines on the ridge above, engineers on the dam crest. Mood: powerful, forward-looking.
```

### fordon – Bilfabriken
Används för: bilförsäljning; branschen fordon.
```
Subject: a car assembly line, rounded 1950s-style cars moving along the line, workers fitting doors and wheels. Mood: rhythmic, modern.
```

### gruva – Gruvan
Används för: kopparpris, gruvtillstånd; branschen råvaror.
```
Subject: an underground iron ore mine, miners with headlamps beside a drilling rig, ore carts on rails disappearing into a tunnel. Mood: dark, heavy, determined.
```

### forsakring – Stormskadan
Används för: stormskador; branschen försäkring.
```
Subject: an insurance assessor with a clipboard inspecting a large fallen tree on a damaged wooden house after a storm, the family watching. Mood: sombre, matter-of-fact.
```

---

## C. Makro och marknad

### centralbank – Räntebeskedet
Används för: alla räntehöjningar och räntesänkningar (Riksbanken, Norges Bank, Nationalbanken, ECB, Seðlabanki).
```
Subject: a central bank board in a grand wood-panelled room, the governor announcing a decision at a long table, journalists with notepads and flash cameras, a large blank chart on an easel. Mood: solemn, tense.
```

### lagkonjunktur – Lågkonjunkturen
Används för: lågkonjunktur, recession.
```
Subject: closed factory gates in the rain, a line of men in coats and caps waiting outside an employment office. Mood: grey, worried.
```

### exportboom – Exportboomen
Används för: högkonjunktur, export.
```
Subject: a quay crowded with export goods, rounded cars, machine parts and crates being hoisted onto a ship, dock workers cheering. Mood: booming, confident.
```

### inflation – Inflationen
Används för: inflationschock.
```
Subject: a grocer changing price cards in a small shop while a woman with a shopping basket looks on in dismay, the price cards show only abstract marks. Mood: uneasy.
```

### olja – Oljepriset
Används för: oljepriset rusar eller rasar.
```
Subject: an oil tanker moored at a refinery, rows of steel barrels on the quay, pipelines and storage tanks. Mood: heavy industry, volatile.
```

### elpris – Elpriset
Används för: elpris slår rekord.
```
Subject: a family sitting by candlelight in a cosy kitchen, the father squinting at the electricity meter, power lines visible through the frosty window. Mood: cold, frugal.
```

### guld – Guldet
Används för: guldpriset.
```
Subject: gold bars stacked in a vault, a jeweller weighing a bar on a brass scale under a lamp. Mood: gleaming, secure.
```

### pandemi – Pandemin
Används för: pandemi.
```
Subject: an empty city street, nurses in masks and caps hurrying past shuttered shops, a lone tram. Mood: eerie, quiet.
```

### svart-svan – Finanskris
Används för: svart svan, finanskris.
```
Subject: a black swan gliding on a dark lake in front of a grand bank building, an anxious crowd gathering at the bank doors. Mood: ominous.
```

### valutakris – Valutakrisen
Används för: isländska kronan faller, kronan stärks.
```
Subject: banknotes blowing in the wind over a small harbour town with fishing boats, a man in a coat chasing them. Mood: chaotic, windswept.
```

### ai-boom – AI-vågen
Används för: AI-våg.
```
Subject: engineers presenting a friendly retro-futuristic robot beside a giant thinking machine with dials and lamps, investors in suits applauding. Mood: excited, futuristic.
```

### strejk – Konflikten
Används för: hamnstrejk, konflikt i avtalsrörelsen, konflikt med facket.
```
Subject: workers in caps holding blank placards outside factory gates, a union speaker on a crate, police watching calmly. Mood: determined.
```

### riksdag – Politiken
Används för: bankskatt, ny lagstiftning, regleringar.
```
Subject: a parliament chamber in debate, a minister at the rostrum, members in rows of wooden benches, journalists in the gallery. Mood: formal, heated.
```

---

## D. Bolagshändelser

### bud – Uppköpsbudet
Används för: bud, uppköp, budplikt.
```
Subject: two businessmen across a boardroom table, one sliding a sealed envelope towards the other, a chessboard between them mid-game. Mood: cool, strategic.
```

### budstrid – Budstriden
Används för: konkurrerande bud, höjt bud.
```
Subject: an auction hall where two rival bidders in suits raise paddles at the same time, the auctioneer pointing with his gavel, a crowd turning to look. Mood: tense, competitive.
```

### konkurs – Konkursen
Används för: konkurs.
```
Subject: a bailiff sealing the doors of a company headquarters, employees carrying cardboard boxes down the steps, a rainy street. Mood: bleak.
```

### notering – Börsintroduktionen
Används för: notering, teckningstid, nyemission till allmänheten.
```
Subject: an opening-bell ceremony at the stock exchange, proud executives at a podium, a hand ringing a brass bell, champagne glasses, brokers applauding. Mood: celebratory.
```

### emission – Nyemissionen
Används för: nyemission, riktad emission, teckningsrätter.
```
Subject: a queue of savers at a bank counter filling in subscription forms, a clerk stamping papers. Mood: orderly, hopeful.
```

### avknoppning – Avknoppningen
Används för: avknoppning, försäljning av affärsområde.
```
Subject: a large steamship lowering a smaller ship with its own crew and blank flag into the water, both crews waving. Mood: new beginning.
```

### likvidation – Likvidationen
Används för: likvidation, tvångslikvidation.
```
Subject: an auction of office furniture in an empty company hall, desks and typewriters with lot numbers shown as abstract marks, a few bargain hunters. Mood: melancholy.
```

### blankning – Blankningsrapporten
Används för: blankningsrapport, blankning.
```
Subject: a sharp-eyed analyst in a dim office at night, a desk lamp over stacks of documents, a magnifying glass, a wall chart with an abstract falling line. Mood: suspicious, sharp.
```

### kreditbetyg – Kreditbetyget
Används för: kreditbetyget sänks.
```
Subject: a stern official at a rating agency bringing down a heavy rubber stamp on a document, colleagues watching over his shoulder. Mood: final, severe.
```

### marginalkrav – Marginalkravet
Används för: marginalkrav, tvångsförsäljning.
```
Subject: a frantic investor shouting into a telephone, ticker tape wrapped around his arm, a broker pointing at a blank board. Mood: panic.
```

### vd – VD-bytet
Används för: ny VD, VD-byte, VD-lön.
```
Subject: a new chief executive shaking hands with the board chairman in a panelled office, a workman replacing a blank brass nameplate on the door. Mood: formal, fresh start.
```

### tvangsinlosen – Tvångsinlösen
Används för: tvångsinlösen.
```
Subject: an elderly shareholder handing a bundle of share certificates across a desk to a lawyer, a fountain pen and a contract between them. Mood: quiet, final.
```

### flaggning – Flaggningen
Används för: flaggning, nya storägare.
```
Subject: a man hoisting signal flags on a mast on the roof of the stock exchange, brokers in the street below looking up and pointing. Mood: alert.
```

### utdelning – Utdelningen
Används för: utdelning, extrautdelning, återköp.
```
Subject: a company treasurer handing envelopes to smiling shareholders at a long table at an annual meeting. Mood: generous, content.
```

### rapport-plus – Stark rapport
Används för: rapport över förväntan, prognosen höjs.
```
Subject: executives in shirtsleeves celebrating around a desk, one pointing at a wall chart with an abstract rising line. Mood: jubilant.
```

### rapport-minus – Vinstvarningen
Används för: rapport under förväntan, vinstvarning.
```
Subject: a chief executive at a press conference with a grim face, storm clouds through the tall window behind him, reporters writing. Mood: gloomy.
```

### stamma – Bolagsstämman
Används för: bolagsstämma, styrelseval, omröstningar.
```
Subject: a packed annual general meeting in a hall, shareholders raising voting cards, the chairman at a podium with a gavel. Mood: civic, lively.
```

### lbo – Förvärvslånet
Används för: LBO, förvärvslån.
```
Subject: a banker placing a towering stack of loan papers on one side of a giant balance scale, a model of a factory on the other side. Mood: precarious.
```

### startup – Riskkapitalet
Används för: startups, investeringsrundor.
```
Subject: two young inventors in a garage workshop demonstrating a strange new gadget to investors in hats and coats. Mood: bold, scrappy.
```

### antitrust – Konkurrensmålet
Används för: Konkurrensverket, förbud, tvångsförsäljning.
```
Subject: a judge with a gavel in a courtroom, a scale model of a large company being separated into two halves on the bench. Mood: authoritative.
```

### krypto – Kryptovalutan
Används för: krypto.
```
Subject: a retro-futuristic "digital mint" in a cavern, rows of humming calculating machines with glowing tubes, miners with pickaxes and coins made of light. Mood: strange, speculative.
```

### derivat – Terminsbörsen
Används för: optioner, terminer, rekordstor optionsaffär.
```
Subject: traders in coloured jackets crowding a commodities pit, hand signals in the air, chalk prices as abstract marks on a blackboard. Mood: frenetic.
```

### fond – Fonden
Används för: fonder.
```
Subject: a fund manager at a large desk surrounded by ledgers and an abacus, a window view of the stock exchange. Mood: calm, calculated.
```

### order – Jätteordern
Används för: jätteorder, förlorad kund.
```
Subject: two businessmen shaking hands on a quay in front of a shipyard with a half-built ship. Mood: triumphant.
```

### lansering – Produktlanseringen
Används för: ny produkt.
```
Subject: a presenter pulling a curtain from a mysterious covered product on a stage, an audience leaning forward. Mood: suspenseful.
```

### nyfabrik – Den nya fabriken
Används för: ny fabrik, kapacitet.
```
Subject: a groundbreaking ceremony, executives with shovels in a muddy field, a sketch of the planned factory on an easel. Mood: optimistic.
```

### aterkallelse – Återkallelsen
Används för: produktåterkallelse.
```
Subject: lorries returning boxed goods to a warehouse, inspectors examining a product on a table. Mood: embarrassed, careful.
```

### itattack – It-attacken
Används för: it-attack.
```
Subject: a retro-futuristic computer room in alarm, sparks flying from a console, technicians pulling cables, a red warning lamp drawn in sepia. Mood: crisis.
```

---

## E. Etik och tillsyn

### insider – Tipset
Används för: dilemmat "Ett tips om ...", insiderinformation.
```
Subject: two men whispering in a dim corner of a café, an envelope slid under the table, the waiter turning away. Mood: secretive.
```

### miljo – Utsläppet
Används för: dilemmat om utsläpp, miljöskandal.
```
Subject: a discoloured stream running from a factory pipe through a meadow, an inspector kneeling with a sample jar. Mood: troubling.
```

### nedlaggning – Sista skiftet
Används för: dilemmat om nedläggning.
```
Subject: workers leaving a small-town factory after the last shift, a guard closing the iron gates, families waiting by the road. Mood: sorrowful.
```

### muta – Provisionen
Används för: dilemmat om muta.
```
Subject: a briefcase full of banknotes passed between two men in a grand hotel lobby, a palm tree hiding half the scene. Mood: shady.
```

### prospekt – Prospektet
Används för: dilemmat om prospektet.
```
Subject: a banker at a desk crossing out lines in a thick document with a heavy pen, a nervous colleague behind him. Mood: uneasy.
```

### razzia – Ekobrottsmyndigheten
Används för: utredning från Ekobrottsmyndigheten.
```
Subject: officials and police carrying boxes of files out of a company headquarters at dawn, a lone photographer on the pavement. Mood: dramatic.
```

### revisor – Revisorn
Används för: revisorn ifrågasätter redovisningen.
```
Subject: an auditor with a magnifying glass bent over open ledgers, a nervous finance director standing behind. Mood: scrutinising.
```

### tillsyn – Finansinspektionen
Används för: tillsynsmätaren (v0.6), FI-utredning, sanktionsavgift.
```
Subject: a hearing room where three officials behind a long table question a banker, a stenographer typing. Mood: serious, formal.
```

### pressuppbad – Skandalen
Används för: ledningen under lupp, skandaler.
```
Subject: an executive pushing through a crowd of reporters with flashbulbs on the steps of a headquarters. Mood: besieged.
```

---

## F. Historiska händelser i fritt spel (v0.6)

Alla bolag och personer är påhittade. Ingen figur ska likna en verklig person.

### tandsticksimperiet – Tändsticksimperiet (1929–1932)
```
Subject: a dapper 1930s financier (fictional, not resembling any real person) at a vast desk piled with bonds and match boxes, a world map with matches pinned into many countries, a city skyline through the window. Mood: grand, fragile.
```

### tandsticksfallet – Imperiet faller
```
Subject: 1932, panicked savers crowding the counters of a grand bank, clerks overwhelmed, a newspaper boy holding a blank front page. Mood: shock.
```

### ranta500 – Räntan 500 procent (1992)
```
Subject: autumn 1992, currency dealers shouting into telephones in a dealing room, a large blank wall board, a cracked coin on a desk in the foreground. Mood: desperate.
```

### badbank – Good bank, bad bank
```
Subject: workers moving files and property deeds from a grand bank building into a plain grey warehouse across the street, officials supervising with clipboards. Mood: methodical, cleaning up.
```

### itbubblan – IT-bubblan (2000)
```
Subject: a retro-futuristic dot-com party, young founders in suits with champagne in front of a giant glowing screen, a large fragile glass bubble hovering above the crowd. Mood: euphoric, precarious.
```

### finanskrisen – Finanskrisen (2008)
```
Subject: bankers in a high-rise office at night staring at a ticker of abstract falling marks, empty trading desks, rain on the windows. Mood: dread.
```

### penningtvatt – Tvättade miljarder
```
Subject: suitcases of banknotes carried through the revolving door of a bank in a Baltic old town, a journalist with a camera watching from a shadowed archway. Mood: noir.
```

### rantechocken – Räntechocken (2022–2023)
```
Subject: a property tycoon standing on top of a tall tower made of stacked apartment buildings, cracks spreading as rain falls, bondholders with umbrellas waiting below. Mood: teetering.
```

### noteringsboom – Noteringsboomen
```
Subject: a long queue of eager savers outside a bank on a sunny morning waiting to buy new shares, a brass band playing. Mood: festive, frothy.
```

---

## G. Särskilda sidor (banner 3:1)

### valkommen – Välkommen till Maktspelet
```
Wide panoramic banner, aspect ratio 3:1.
Subject: a panoramic view of a Nordic capital harbour, the stock exchange building, steamships, trams and seagulls, morning light. Mood: inviting.
```

### arsskifte – Årsskiftet
```
Wide panoramic banner, aspect ratio 3:1.
Subject: fireworks over a city waterfront on New Year's Eve, couples in coats and hats watching from a bridge. Mood: festive.
```

### halva-norden – Du kontrollerar halva Norden
```
Wide panoramic banner, aspect ratio 3:1.
Subject: a triumphant tycoon on a balcony overlooking a vast map of the Nordic countries spread across the city below, crowds cheering. Mood: victorious.
```

### spelet-slut – Spelet är slut
```
Wide panoramic banner, aspect ratio 3:1.
Subject: evening, a lone investor in a hat walking away from the stock exchange as the street lamps light up, long shadows. Mood: reflective.
```

## H. Räntor och fastigheter (v0.7)

Samma stilblock och standardformat som grupp A–F. Spara som `src/assets/img/<id>.jpg`.

### rantebesked – Räntebeskedet
```
Landscape, aspect ratio 3:2.
Subject: a central bank governor in a dark suit reading a statement at a lectern before a row of reporters with notebooks and press cameras, a large blank chart board behind him. Mood: tense anticipation.
```

### rapportdag – Rapportdag på börsen
```
Landscape, aspect ratio 3:2.
Subject: analysts in shirtsleeves leaning over freshly printed quarterly reports at a long desk, a clerk chalking figures on a blank quotation board behind them. Mood: focused.
```

### fastighet-kris – Fastigheter till salu
```
Landscape, aspect ratio 3:2.
Subject: a stately office building with a large blank sign board hanging from the facade, a banker in a bowler hat and a worried landlord talking on the pavement below. Mood: strained.
```

### stamning – Målet i domstolen
```
Landscape, aspect ratio 3:2.
Subject: a wood-panelled courtroom, two lawyers in gowns arguing before a judge, stacks of documents on the tables, spectators in hats on the benches. Mood: solemn.
```

### blankningsrapport – Blankarens granskning
```
Landscape, aspect ratio 3:2.
Subject: a sharp-featured investigator with a magnifying glass bent over open ledgers under a desk lamp, pinned papers and string on the wall behind him. Mood: suspicious.
```

### sammanlaggning – Aktierna läggs samman
```
Landscape, aspect ratio 3:2.
Subject: a clerk feeding a thick bundle of small share certificates into a heavy press that turns out a single large certificate, ledger books on the counter. Mood: matter-of-fact.
```

### bostadspriser – Bostadsmarknaden
```
Landscape, aspect ratio 3:2.
Subject: a row of terraced houses with small blank viewing signs in the gardens, a young couple and an estate agent with a clipboard at a gate. Mood: uncertain.
```

### konvertering – Konvertibler blir aktier
```
Landscape, aspect ratio 3:2.
Subject: at a bank counter an investor hands over a bond certificate with coupons and receives a stack of share certificates from a clerk behind a brass grille. Mood: satisfied.
```

## I. Porträtt av motspelarna (v0.13)

Realistiska fotografier av **påhittade** personer, en per motspelare. Porträtten visas i spelarlistan, i Börsposten och på motspelarens sida. De har en egen stil: kopiera **porträttstilen** nedan i stället för stilblocket ovan, lägg till formatraden och sedan personens beskrivning.

Spara som JPG, 1024 × 1024 px, med filnamnet `src/assets/portratt/<id>.jpg`. Personen ska vara centrerad med plats runt huvudet, eftersom bilden även visas som en rund miniatyr.

Generera några varianter per person och välj den som inte liknar någon känd person. Ta inte med verkliga namn, företagsnamn eller logotyper i prompten.

### Porträttstil (samma för alla porträtt)

```
Photorealistic editorial portrait photograph of a fictional person, as for a business magazine profile. Shot on a full-frame camera with an 85 mm lens at f/2.8, natural soft key light from one side, subtle rim light, shallow depth of field, true-to-life skin texture without retouching artefacts. Head and shoulders, the person looks into the camera, face centred with clear space above the head and on both sides. Muted, slightly cool Scandinavian colour grading. The person is entirely invented and must not resemble any real, famous or public person. No text, no logos, no brand names, no jewellery with symbols, no watermark.
```

### Format

`Square portrait, aspect ratio 1:1.`

### Mall för ett nytt porträtt

```
[Porträttstil]
Square portrait, aspect ratio 1:1.
Person: <ålder, utseende, hår, klädsel>. Expression: <uttryck>. Setting: <bakgrund, oskarp>.
```

### person-baronessan – Baronessan von Börs (raider, Sverige)
```
Square portrait, aspect ratio 1:1.
Person: a Swedish woman in her early sixties with silver hair in a sharp short bob, high cheekbones, a tailored black blazer over a white silk blouse, a single pearl earring. Expression: confident, faintly amused, one eyebrow slightly raised. Setting: a dark wood-panelled boardroom softly out of focus.
```

### person-norrsken – Ingrid Norrsken (värdeinvesterare, Sverige)
```
Square portrait, aspect ratio 1:1.
Person: a Swedish woman around fifty-five with shoulder-length ash-blonde hair, reading glasses pushed up on her head, a grey wool cardigan over a navy shirt. Expression: calm and attentive, a patient slight smile. Setting: a quiet study with bookshelves and annual reports, out of focus.
```

### person-sixten – Sixten Spekulant (spekulant, Sverige)
```
Square portrait, aspect ratio 1:1.
Person: a Swedish man in his late thirties with tousled dark blond hair, a trimmed stubble beard, an open-collared light blue shirt under a slim dark suit jacket. Expression: restless energy, a quick grin, eyes slightly narrowed. Setting: a trading room with blurred screens glowing in green and red.
```

### person-fjallhojd – Gunnar Fjällhöjd (industriell, Sverige)
```
Square portrait, aspect ratio 1:1.
Person: a broad-shouldered Swedish man in his mid-sixties with close-cropped grey hair, weathered face, a dark grey suit with an open-collared white shirt and no tie. Expression: serious, steady, a firm closed mouth. Setting: a factory floor with machinery softly out of focus behind a glass wall.
```

### person-lindqvist – Saga Lindqvist (tillväxt, Sverige)
```
Square portrait, aspect ratio 1:1.
Person: a Swedish woman around thirty-two with long straight light-brown hair, minimal make-up, a cream knitted sweater and a thin gold necklace without pendant. Expression: open, curious, an easy smile. Setting: a bright startup office with plants and a whiteboard, out of focus.
```

### person-brekke – Olav Brekke (industriell, Norge)
```
Square portrait, aspect ratio 1:1.
Person: a Norwegian man in his late fifties with a full reddish-grey beard and thinning hair, ruddy cheeks, a navy wool sweater over a collared shirt. Expression: genial but shrewd, crinkles around the eyes. Setting: a harbour office window with ships and grey sea blurred behind him.
```

### person-kjaer – Mette Kjær (aktivist, Danmark)
```
Square portrait, aspect ratio 1:1.
Person: a Danish woman in her mid-forties with a dark pixie haircut, strong eyebrows, a black turtleneck and a camel coat over her shoulders. Expression: direct, challenging, chin slightly raised. Setting: a modern meeting room with concrete and glass, out of focus.
```

### person-virtanen – Aino Virtanen (pensionsförvaltare, Finland)
```
Square portrait, aspect ratio 1:1.
Person: a Finnish woman around sixty with straight white-blonde hair in a low ponytail, light blue eyes, a charcoal suit jacket over a pale grey blouse. Expression: composed and thoughtful, a reserved hint of a smile. Setting: a calm Nordic office with birch wood and soft daylight, out of focus.
```

### person-thorsson – Einar Thorsson (bankir, Island)
```
Square portrait, aspect ratio 1:1.
Person: an Icelandic man in his mid-forties with slicked-back dark hair, a neatly trimmed beard, a sharp navy three-piece suit and a crisp white shirt with a dark tie. Expression: self-assured, a slightly too confident smile. Setting: a sleek bank lobby with dark stone and a volcanic landscape painting, out of focus.
```

### person-stjernskold – Familjen Stjernsköld (ägarsfär, Sverige)
```
Square portrait, aspect ratio 1:1.
Person: the family patriarch, a distinguished Swedish man in his mid-seventies with swept-back white hair, a tweed jacket, a pale blue shirt and a dark green knitted tie. Expression: dignified, quietly assessing, lips pressed together. Setting: a manor-house library with old portraits on the walls, out of focus.
```

### person-aberg – Kim Åberg (algoritmhandlare, Sverige)
```
Square portrait, aspect ratio 1:1.
Person: a Swedish person in their late twenties with short dark hair, rimless glasses, a plain black hoodie under a dark bomber jacket. Expression: neutral and focused, a faint distracted look. Setting: a dim room lit by several monitors with blurred code and charts.
```

### person-dahl – Ragnhild Dahl (blankare, Norge)
```
Square portrait, aspect ratio 1:1.
Person: a Norwegian woman around forty with auburn hair tied back, freckles, a dark green blazer over a black top. Expression: sceptical, a knowing half-smile, arms crossed just below the frame. Setting: a cluttered research desk with stacks of reports and a laptop, out of focus.
```
