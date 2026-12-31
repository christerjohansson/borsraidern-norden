# Moddar i Maktspelet

En modd är en JSON-fil med egna bolag, motspelare, händelser eller ett scenario. Du importerar den på startsidan under *Egna bolag och scenarier (modd)*. Bolagen läggs till bland de riktiga eller ersätter dem om du kryssar i *Spela bara med moddens bolag*. Modden följer med sparfilen och resultatfilen.

En modd är bara data. Den kan inte köra kod, och allt den innehåller kontrolleras innan spelet startar.

Ett färdigt exempel finns i [moddar/exempel-modd.json](moddar/exempel-modd.json).

## Format

```json
{
  "format": "maktspelet-modd",
  "version": 1,
  "name": "Västkustens bolag",
  "author": "Ditt namn",
  "description": "Valfri beskrivning, högst 500 tecken.",
  "companies": [
    {
      "id": "mod-hav-verkstad",
      "name": "Havsbris Verkstad",
      "ticker": "HAVB",
      "country": "SE",
      "list": "Mid",
      "sector": "verkstad",
      "currency": "SEK",
      "shareClasses": [
        { "cls": "A", "shares": 10000000, "votesPerShare": 10, "listed": true },
        { "cls": "B", "shares": 90000000, "votesPerShare": 1, "listed": true }
      ],
      "marketCap": 12000000000,
      "revenue": 9000000000,
      "ebit": 1100000000,
      "netDebt": 2000000000,
      "dividendPerShare": 3
    }
  ]
}
```

## Fält och gränser

| Fält | Krav |
|---|---|
| `format` | Exakt `"maktspelet-modd"`. |
| `version` | `1`, eller `2` för egna händelser och scenarier. |
| `name` | 1–60 tecken. |
| `companies` | 1–200 bolag. Får utelämnas om modden har motspelare, händelser eller ett scenario. |
| `id` | Börjar med `mod-` och innehåller bara a–z, 0–9 och bindestreck. Unikt, och får inte krocka med ett riktigt bolag. |
| `name` (bolaget) | 1–60 tecken. |
| `ticker` | 1–10 tecken: versaler, siffror, mellanslag, punkt eller bindestreck. |
| `country` | `SE`, `FI`, `DK`, `NO` eller `IS`. |
| `currency` | Ska höra till landet: SE → `SEK`, FI → `EUR`, DK → `DKK`, NO → `NOK`, IS → `ISK`. |
| `list` | `Large`, `Mid`, `Small`, `FirstNorth` eller `Growth`. |
| `sector` | `bank`, `forsakring`, `investmentbolag`, `fastighet`, `verkstad`, `fordon`, `telekom`, `it`, `spel`, `halsovard`, `lakemedel`, `medtech`, `ravaror`, `energi`, `olja`, `sjofart`, `detaljhandel`, `konsument`, `livsmedel`, `bygg`, `skog`, `forsvar`, `transport` eller `media`. |
| `marketCap` | Börsvärde i bolagets valuta, motsvarande 10 miljoner–5 000 miljarder kronor. |
| `revenue` | Omsättning per år. Positiv och högst 50 × börsvärdet. |
| `ebit` | Rörelseresultat per år. Får vara negativt men inte större än omsättningen. |
| `netDebt` | Räntebärande skulder minus kassa. Mellan minus börsvärdet och tio gånger börsvärdet. |
| `shareClasses` | 1–3 aktieslag med unika namn. Antal aktier 100 000–100 miljarder, 1–10 röster per aktie, och minst ett noterat aktieslag. |
| `dividendPerShare` | Utdelning per aktie, mellan 0 och 30 % av kursen (börsvärde delat med antal aktier). |

Moddens bolag märks alltid som *påhittade* och får datakvaliteten *fiktiv*. Fält som inte står i tabellen tas bort.

## Egna motspelare

En modd kan också innehålla egna motspelare i listan `personas` (högst 12). De kommer först bland motspelarna i spelet, och resten av platserna fylls med spelets egna personer. En modd får innehålla bara motspelare; då kan `companies` vara en tom lista.

```json
"personas": [
  { "name": "Doris Dyrbar", "country": "FI", "style": "raider", "color": "#aa3344", "risk": 0.7, "ethics": -0.2,
    "sectors": ["skog"], "trait": "Köper skogsbolag", "quote": "Träd växer långsamt, priser fort." }
]
```

| Fält | Gräns |
| --- | --- |
| `name` | 1–40 tecken |
| `country` | SE, FI, DK, NO eller IS |
| `style` | raider, värdeinvesterare, spekulant, industriell, tillväxt, aktivist, pensionsförvaltare, bankir, ägarsfär, algoritmhandlare eller blankare |
| `color` | `#rrggbb` |
| `risk` | riskvilja 0–1; hög riskvilja ger större poster |
| `ethics` | etik −1…1; −0,3 eller lägre sprider rykten, 0,5 eller högre säljer av när en spelare fuskar |
| `sectors` | högst fem bransch-id, samma som för bolagen |
| `trait` | kännetecken, 1–80 tecken |
| `quote` | citat som Börsposten använder, 1–140 tecken |

Egna motspelare har inget porträtt och visas med en platshållare.

## Tips

- **Fastighetsbolag** (`"sector": "fastighet"`) får automatiskt en fastighetsbok. Belåningsgraden räknas fram ur nettoskulden och rörelseresultatet.
- **Banker och försäkringsbolag** får en egen balansräkning.
- **Rörelseresultatet styr värderingen.** Ett bolag med negativt rörelseresultat värderas på omsättningen.
- **A- och B-aktier** med olika röstvärde gör det möjligt att ta kontroll billigt, precis som i verkligheten.

## Felsökning

Spelet visar upp till åtta fel och anger vilket bolag och vilket fält det gäller, till exempel:

- `Bolag 3 (Kustgatan Fastigheter): valuta måste vara SEK för SE.`
- `Bolag 1 (…): id måste börja med "mod-" …`
- `Filen kunde inte läsas som JSON.`: kontrollera kommatecken, citattecken och att filen är sparad som UTF-8.

## Klassrum

Läraren kan välja en modd när startkoden skapas. Eleverna importerar samma fil innan de anger koden. Se [LARARHANDLEDNING.md](LARARHANDLEDNING.md).

## Version 2: egna händelser

Sätt `"version": 2` för att använda händelser och scenarier. Händelserna i listan `events` (högst 60) blandas med spelets egna.

| Fält | Gräns |
| --- | --- |
| `id` | Börjar med `mod-`, unikt i filen |
| `scope` | `makro`, `bransch` eller `bolag`. En branschhändelse behöver `sectors`. |
| `kind` | `neutral`, `positiv` eller `negativ` |
| `weight` | 0,1–10. Spelets egna händelser har oftast mellan 1 och 4. |
| `title`, `body` | 1–120 och 1–500 tecken. I bolagshändelser ersätts `{bolag}` med bolagets namn. |
| `sectors`, `country` | Valfria. 1–10 branscher, och ett land. |
| `effect` | Minst en effekt. Makro och bransch: `gdp` ±0,05, `rate` ±0,02, `sentiment` ±0,5, `sectorDemand` ±0,4 och `commodity` (`oil`, `gold`, `copper`, `electricity`) −0,5 till 1. Bolag: `revenueShock` och `drift` ±0,5. |

## Version 2: ett eget scenario

Ett komplett exempel finns i [moddar/exempel-scenario.json](moddar/exempel-scenario.json).

| Fält i `scenario` | Gräns |
| --- | --- |
| `title`, `intro` | 1–60 och 1–800 tecken |
| `days` | 21–1 260 börsdagar (252 är ett år) |
| `startCapitalSEK` | 10 000 kr–100 miljarder kr |
| `aiCount` | 0–6 motspelare |
| `eventFrequency` | 0–2. Vid 0 kommer bara scenariots egna steg. |
| `goal` | `{ "kind": "index" }`, `{ "kind": "formogenhet", "valueSEK": … }` eller `{ "kind": "kontroll", "companyId": … }`. Förmögenheten måste vara högre än startkapitalet, och kontroll genom dina egna bolag räknas. |
| `start` | Valfri effekt dag 0 |
| `steps` | Högst 60 steg med `day`, `title`, `body`, `tone` och valfri `effect` |
| `lesson` | Valfri, högst 500 tecken. Visas när scenariot är slut. |

En `effect` i ett scenario kan innehålla `gdp` ±0,08, `rate` ±0,05 och `sentiment` ±1, `sectors` med `price` 0,2–3 per bransch, och `companies` med `price` 0,05–5, `drift` ±1, `revenue` −0,9 till 2 och `debt` −0,5 till 2 per bolag. `price` är en faktor: 0,8 betyder att kursen faller med 20 %. Branscheffekter gäller spelets riktiga bolag, så ändra moddens egna bolag under `companies`.

`companyId` är ett bolag i modden eller ett av spelets bolag. Scenariot startar inte med *Spela bara med moddens bolag* om det använder något av spelets bolag.
