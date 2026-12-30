# Nordenkarta 0.11.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ersätt stadskartorna med en realistisk karta över hela Norden där ett klick på en huvudstad öppnar landets börs.

**Architecture:** Ett Python-skript ritar kartbilden ur Natural Earth (10m) och skriver huvudstädernas bildkoordinater; bild och koordinater checkas in och byggs in av Vite (fungerar offline och i Windows-programmet). En Preact-komponent `NordicMap` lägger klickbara huvudstadsetiketter över bilden; ett klick öppnar Marknad filtrerad på landet. Stadskartorna, huvudkontoren och deras kod tas bort.

**Tech Stack:** Python 3 (shapely, pyproj, matplotlib, Pillow) för kartbilden; Vite/TypeScript/Preact/Vitest.

**Spec:** Användarens beslut i chatten 2026-12-30: Natural Earth utan terrängbild, exakt stil som exemplet (artifact "Nordenkarta med Natural Earth"); huvudstäderna Stockholm, Oslo, Köpenhamn, Helsingfors, Reykjavik markerade; klick på huvudstad → landets börs där man köper och säljer landets bolag; alla stadskartor med huvudkontor tas bort, bara Nordenkartan används.

## Global Constraints

- Inga externa kartbilder eller nätanrop i spelet: kartan är en inbyggd bild.
- Börsnamn: SE Nasdaq Stockholm, NO Oslo Børs, DK Nasdaq Copenhagen, FI Nasdaq Helsinki, IS Nasdaq Iceland.
- Etiketten visar stad, börs, antal noterade bolag, börsvärde och dagens rörelse (börsvärdesviktad, från `CompanyRow.change1d`). Inga påhittade indexnivåer.
- Motorn och sparformatet ändras inte; referensvärdet RVDMCYSS oförändrat.
- Källhänvisning "Kartdata: Natural Earth" syns på kartan.

## Review Focus

- Etiketterna får inte täcka varandra eller hamna utanför kartan på smala skärmar (720 px pane, mobil).
- Tangentbord och skärmläsare: varje huvudstad är en knapp med tydligt namn.
- Klick på huvudstad i klassiskt tema (vänsterfältet) och i modernt tema leder båda till Marknad med rätt land valt, och landsfiltret går att ändra efteråt.
- Avnoterade bolag räknas inte i antal och börsvärde.
- Inga rester av stadskartor/huvudkontor i UI, ordlista eller dokumentation.

---

### Task 1: Kartbild ur Natural Earth
**Files:** Create `scripts/karta/rita_norden.py`, `scripts/karta/README.md`, `src/media/norden.webp`, `src/media/norden-huvudstader.json`; Test `tests/media/nordenkarta.test.ts`
- Test: JSON har de fem länderna med x/y i procent inom 0–100, Stockholm öster om Oslo, Reykjavik längst västerut, Köpenhamn längst söderut.
- Skriptet laddar ner GeoJSON till `.cache/natural-earth/` (git-ignorerad), ritar 1600×1200 och skriver koordinater i procent.

### Task 2: Komponenten NordicMap
**Files:** Create `src/ui/NordicMap.tsx`; Modify `src/ui/modern.css`/`styles.css`; Test `tests/ui/nordenkarta.test.tsx`
- `nordicMarkets(companies: CompanyRow[]): Record<Country, { count: number; capSEK: number; change1d: number }>` (avnoterade exkluderade, viktat på börsvärde).
- `NordicMap({ companies, onOpenCountry })`: bild + fem knappar (`aria-label` "Öppna Nasdaq Stockholm, Stockholm") + källrad.

### Task 3: Koppla in kartan, ta bort stadskartor
**Files:** Modify `src/ui/App.tsx`, `src/ui/LeftPane.tsx`, `src/ui/modern/Shell.tsx`, `src/ui/Market.tsx` (`country` startvärde), `src/data/glossary.ts`; Delete `src/ui/CityMapView.tsx`, `src/media/maps.ts`, `src/media/hq.ts`, `tests/media/hq.test.ts`; Modify `tests/ui/borsposten.test.tsx`
- Klick på huvudstad → sidan/fliken Marknad med landet valt (båda teman).
- Sidan heter Nordenkarta.

### Task 4: Dokumentation, bilder, release
- README/HANDBOK/bildprompter, CHANGELOG 0.11.0, nya skärmbilder och banner, granskning, git flow till v0.11.0, synk till lokala repot.
