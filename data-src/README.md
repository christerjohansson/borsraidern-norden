# Källdata för bolag

En rad per bolag, fält separerade med `|`:

`ticker|namn|lista|bransch|börsvärde_mdr|kurs|omsättning_mdr|ebit_mdr|nettoskuld_mdr|utdelning_per_aktie|kvalitet|aktieslag`

- Belopp i miljarder i landets valuta, kurs och utdelning i landets valuta.
- lista: L=Large, M=Mid, S=Small, FN=First North, G=Euronext Growth.
- kvalitet: k=känd, u=uppskattad, f=fiktiv. Tomt = u om omsättning finns, annars f.
- Tomma fält för omsättning/ebit/skuld/utdelning härleds från branschens typiska värden (då blir kvaliteten f).
- aktieslag: tomt = ett aktieslag. `A10/B1@0.06` = A-aktie med 10 röster (6 % av aktierna), B med 1 röst. Suffix `u` = första slaget är onoterat.

Siffrorna är ungefärliga ögonblicksvärden (2025) och används bara som startläge i simuleringen.
Kör `node scripts/build-companies.mjs` för att generera `src/data/companies/*.json`.
