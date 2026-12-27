/** Centralbanker: räntebesked på fasta beslutsdagar, räntebana och marknadens förväntan. */
import type { CentralBankState, Country, MacroState, SectorId, World } from './types';
import { taylorRate } from './macro';
import { termPremium } from './instruments/init';
import { TRADING_DAYS_PER_YEAR } from './types';

/** Beslutsdagar (dag i året) för Riksbanken. Övriga banker är förskjutna några dagar. */
export const DECISION_DAYS = [21, 52, 84, 115, 147, 178, 210, 241];
export const COUNTRIES: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];
export const CB_NAMES: Record<Country, string> = { SE: 'Riksbanken', FI: 'ECB', DK: 'Nationalbanken', NO: 'Norges Bank', IS: 'Seðlabanki' };
const OFFSET: Record<Country, number> = { SE: 0, FI: 1, DK: 2, NO: 3, IS: 1 };

/** Första beslutsdagen efter `day`. */
export function nextDecisionDay(day: number, country: Country): number {
  for (let d = day + 1; d <= day + TRADING_DAYS_PER_YEAR + 1; d++) {
    const inYear = (((d - OFFSET[country]) % TRADING_DAYS_PER_YEAR) + TRADING_DAYS_PER_YEAR) % TRADING_DAYS_PER_YEAR;
    if (DECISION_DAYS.includes(inYear)) return d;
  }
  return day + 1;
}

/** Startläge: skuggräntan är lika med styrräntan och banan är platt. */
export function initCentralBanks(m: MacroState, day: number): CentralBankState[] {
  return COUNTRIES.map((country) => {
    const rate = m.perCountry[country].policyRate;
    return { country, name: CB_NAMES[country], shadowRate: rate, nextDecisionDay: nextDecisionDay(day, country), path: [rate, rate, rate, rate] };
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const grid = (r: number) => Math.round(r * 400) / 400;
const pct = (r: number) => `${(r * 100).toFixed(2).replace('.', ',')} %`;

/** Ett beslut: håll vid liten avvikelse, annars 0,25 (0,50 om avvikelsen är över 0,75 procentenheter). */
export function decideRate(rate: number, shadow: number): number {
  const gap = shadow - rate;
  if (Math.abs(gap) < 0.00125) return rate;
  const step = Math.abs(gap) > 0.0075 ? 0.005 : 0.0025;
  return grid(rate + Math.sign(gap) * step);
}

/** Prognos för de fyra kommande besluten givet dagens skuggränta. */
export function ratePath(cb: Pick<CentralBankState, 'shadowRate'>, rate: number): number[] {
  const out: number[] = [];
  let r = rate;
  for (let i = 0; i < 4; i++) { r = decideRate(r, cb.shadowRate); out.push(r); }
  return out;
}

/** Kursreaktion per bransch på en överraskning (beslut minus förväntan). */
const REACTION: Partial<Record<SectorId, number>> = { fastighet: -3, bygg: -3, bank: 1 };

/** Dagligt steg: skuggräntan följer Taylorregeln; på beslutsdagar fattas ett räntebesked. */
export function stepCentralBanks(w0: World): World {
  if (!w0.centralBanks) return w0;
  let w = w0;
  const banks: CentralBankState[] = [];
  for (const b0 of w0.centralBanks) {
    const cm = w.macro.perCountry[b0.country];
    const shadowRate = clamp(b0.shadowRate + (taylorRate(b0.country, cm) - b0.shadowRate) * 0.01, -0.01, 0.12);
    let b: CentralBankState = { ...b0, shadowRate };
    if (w.day >= b0.nextDecisionDay) {
      const old = cm.policyRate;
      const rate = decideRate(old, shadowRate);
      const expected = b0.path[0] ?? old;
      const surprise = rate - expected;
      const path = ratePath(b, rate);
      b = { ...b, nextDecisionDay: nextDecisionDay(w.day, b.country), path, lastDecision: { day: w.day, rate, expected, surprise } };
      const macro = { ...w.macro, perCountry: { ...w.macro.perCountry, [b.country]: { ...cm, policyRate: rate } } };
      if (surprise !== 0) macro.sentiment = clamp(macro.sentiment - 2 * surprise * (b.country === 'SE' ? 1 : 0.3), -1, 1);
      const companies = surprise === 0 ? w.companies : w.companies.map((c) =>
        c.country === b.country && c.status === 'listed' ? { ...c, newsDrift: c.newsDrift + (REACTION[c.sector] ?? -1.5) * surprise } : c);
      w = { ...w, macro, companies };
      if (b.country === 'SE' || rate !== old || Math.abs(surprise) >= 0.0025) {
        const verb = rate > old ? `höjer styrräntan till ${pct(rate)}` : rate < old ? `sänker styrräntan till ${pct(rate)}` : `lämnar styrräntan oförändrad på ${pct(rate)}`;
        const body = `Marknaden väntade sig ${pct(expected)}. Räntebanan pekar mot ${pct(path[3])} om ett år.`;
        w = { ...w, news: [...w.news, { day: w.day, title: `${b.name} ${verb}`, body, tone: surprise > 0 ? 'negativ' as const : surprise < 0 ? 'positiv' as const : 'neutral' as const, image: 'rantebesked' }].slice(-500) };
      }
    }
    banks.push(b);
  }
  return { ...w, centralBanks: banks };
}

/** Stibor: rörlig referensränta = styrränta + 0,2 procentenheter. */
export const STIBOR_SPREAD = 0.002;

/** Swapränta: genomsnittet av räntebanan plus Stiborpåslag och löptidspremie. */
export function swapRate(w: Pick<World, 'macro' | 'centralBanks'>, country: Country, years: number): number {
  const cb = w.centralBanks?.find((b) => b.country === country);
  const path = cb?.path?.length ? cb.path : [w.macro.perCountry[country].policyRate];
  const avg = path.reduce((s, r) => s + r, 0) / path.length;
  return avg + STIBOR_SPREAD + termPremium(years);
}
