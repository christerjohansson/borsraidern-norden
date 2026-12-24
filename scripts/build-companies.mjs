// Bygger src/data/companies/*.json från data-src/*.txt (se data-src/README.md).
import { readFileSync, writeFileSync } from 'node:fs';

const COUNTRIES = { se: ['SE', 'SEK'], fi: ['FI', 'EUR'], dk: ['DK', 'DKK'], no: ['NO', 'NOK'], is: ['IS', 'ISK'] };
const LISTS = { L: 'Large', M: 'Mid', S: 'Small', FN: 'FirstNorth', G: 'Growth' };
const Q = { k: 'känd', u: 'uppskattad', f: 'fiktiv' };
// Typiska nyckeltal per bransch (EV/EBIT, marginal) – speglar src/data/sectors.ts.
const TYP = {
  bank: [10, 0.45], forsakring: [12, 0.18], investmentbolag: [14, 0.6], fastighet: [20, 0.55], verkstad: [15, 0.14],
  fordon: [9, 0.1], telekom: [13, 0.18], it: [22, 0.15], spel: [16, 0.25], halsovard: [18, 0.1], lakemedel: [20, 0.3],
  medtech: [22, 0.2], ravaror: [8, 0.2], energi: [12, 0.25], olja: [6, 0.3], sjofart: [6, 0.2], detaljhandel: [14, 0.08],
  konsument: [16, 0.12], livsmedel: [15, 0.08], bygg: [11, 0.07], skog: [11, 0.13], forsvar: [20, 0.12], transport: [11, 0.08], media: [12, 0.12],
};
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (s) => (s === undefined || s.trim() === '' ? undefined : Number(s));

for (const [file, [country, currency]] of Object.entries(COUNTRIES)) {
  const rows = readFileSync(`data-src/${file}.txt`, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const out = rows.map((line) => {
    const [ticker, name, list, sector, mcapS, priceS, revS, ebitS, ndS, dpsS, qS, clsS] = line.split('|');
    const mcap = num(mcapS) * 1e9;
    const price = num(priceS);
    const [ev, margin] = TYP[sector] ?? [12, 0.1];
    let rev = num(revS), ebit = num(ebitS), nd = num(ndS), dps = num(dpsS);
    const derived = rev === undefined;
    if (ebit === undefined) ebit = mcap / 1e9 / ev;
    if (rev === undefined) rev = ebit / margin;
    if (nd === undefined) nd = (mcap / 1e9) * (sector === 'fastighet' ? 0.8 : sector === 'bank' || sector === 'forsakring' ? 0 : 0.15);
    const totalShares = Math.round(mcap / price);
    if (dps === undefined) dps = ebit > 0 ? Math.round(((ebit * 0.78 * 0.4) / (totalShares / 1e9)) * 100) / 100 : 0;
    let shareClasses = [{ cls: 'Aktie', shares: totalShares, votesPerShare: 1, listed: true }];
    if (clsS && clsS.trim()) {
      const m = clsS.trim().match(/^([A-Z]+)([\d.]+)\/([A-Z]+)([\d.]+)@([\d.]+)(u?)$/);
      if (!m) throw new Error(`Ogiltigt aktieslag för ${name}: ${clsS}`);
      const frac = Number(m[5]);
      const a = Math.round(totalShares * frac);
      shareClasses = [
        { cls: m[1], shares: a, votesPerShare: Number(m[2]), listed: m[6] !== 'u' },
        { cls: m[3], shares: totalShares - a, votesPerShare: Number(m[4]), listed: true },
      ];
    }
    const quality = qS && qS.trim() ? Q[qS.trim()] : derived ? 'fiktiv' : 'uppskattad';
    return {
      id: `${country.toLowerCase()}-${slug(ticker)}`,
      name, ticker, country, list: LISTS[list], sector, currency, shareClasses,
      marketCap: mcap, revenue: rev * 1e9, ebit: ebit * 1e9, netDebt: nd * 1e9, dividendPerShare: dps,
      dataQuality: derived && quality !== 'känd' ? 'fiktiv' : quality,
    };
  });
  writeFileSync(`src/data/companies/${file}.json`, JSON.stringify(out, null, 1));
  console.log(`${file}: ${out.length} bolag`);
}
