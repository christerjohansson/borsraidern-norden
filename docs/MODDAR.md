# Moddar – egna bolag i Maktspelet

En modd är en JSON-fil med egna bolag. Du importerar den på startsidan under *Egna bolag (modd)*. Bolagen läggs till bland de riktiga eller ersätter dem om du kryssar i *Spela bara med moddens bolag*. Modden följer med sparfilen och resultatfilen.

En modd är bara data. Den kan inte köra kod, och allt den innehåller kontrolleras innan spelet startar.

Ett färdigt exempel finns i [moddar/exempel-modd.json](moddar/exempel-modd.json).

## Format

```json
{
  "format": "borsraidern-modd",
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
| `format` | Exakt `"borsraidern-modd"` (namnet är kvar från spelets tidigare namn, så att äldre moddar fungerar). |
| `version` | `1`. |
| `name` | 1–60 tecken. |
| `companies` | 1–200 bolag. |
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
