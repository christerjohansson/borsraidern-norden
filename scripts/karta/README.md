# Nordenkartan

`rita_norden.py` ritar spelets karta över Norden ur [Natural Earth](https://www.naturalearthdata.com/) (10m-data, fri att använda utan villkor) och skriver:

- `src/media/norden.webp` – kartbilden, 1600 × 1200 bildpunkter
- `src/media/norden-huvudstader.json` – huvudstädernas läge i procent av bildens bredd och höjd

Båda filerna är incheckade, så spelet behöver inte skriptet för att byggas. Kör det bara om kartan ska ändras:

```bash
pip install shapely pyproj matplotlib pillow
python scripts/karta/rita_norden.py
python scripts/karta/landsformer.py   # ländernas konturer till den färgade kartan
```

Första gången hämtas Natural Earths GeoJSON-filer från GitHub till `.cache/natural-earth/` (cirka 70 MB, ignoreras av git).

Kartan använder en Lambert-projektion med lika yta centrerad på 63° N, 6° Ö. Utsnittet, färgerna och vilka lager som ritas (havsdjup, land, glaciärer, sjöar, älvar och gränser) står överst i skriptet.
