/** Ränteswappar: betala fast och ta emot rörlig ränta (qty > 0) eller tvärtom (qty < 0). */
import type { Country, World } from '../types';
import { DAYS_PER_QUARTER, TRADING_DAYS_PER_YEAR } from '../types';
import { swapRate, STIBOR_SPREAD } from '../centralBank';

/** Nominellt belopp per kontrakt (SEK). */
export const SWAP_NOTIONAL = 1_000_000;
/** Säkerhet per kontrakt som andel av det nominella beloppet. */
export const SWAP_MARGIN = 0.03;
export const SWAP_YEARS = [2, 5, 10] as const;

export interface SwapSpec { country: Country; years: number; fixed: number; startDay: number }

export const swapKey = (country: Country, years: number, fixed: number, startDay: number) => `SWP:${country}:${years}:${fixed}:${startDay}`;
export function parseSwapKey(key: string): SwapSpec | null {
  const p = key.split(':');
  if (p[0] !== 'SWP' || p.length !== 5) return null;
  const years = Number(p[2]), fixed = Number(p[3]), startDay = Number(p[4]);
  if (!Number.isFinite(years) || !Number.isFinite(fixed) || !Number.isFinite(startDay)) return null;
  return { country: p[1] as Country, years, fixed, startDay };
}

const round4 = (r: number) => Math.round(r * 10000) / 10000;
/** Swappen som kan ingås idag: fast ränta = dagens swapränta avrundad till en hundradels procent. */
export const currentSwapKey = (w: World, country: Country, years: number) => swapKey(country, years, round4(swapRate(w, country, years)), w.day);

export const maturityDay = (s: SwapSpec) => s.startDay + s.years * TRADING_DAYS_PER_YEAR;

/** Marknadsvärde per kontrakt för den som betalar fast. */
export function swapValueSEK(w: World, key: string): number {
  const s = parseSwapKey(key);
  if (!s) return 0;
  const yearsLeft = (maturityDay(s) - w.day) / TRADING_DAYS_PER_YEAR;
  if (yearsLeft <= 0) return 0;
  const cur = swapRate(w, s.country, yearsLeft);
  let annuity = 0;
  for (let k = 1; k <= Math.ceil(yearsLeft * 4); k++) annuity += 0.25 / (1 + cur) ** (k * 0.25);
  return (cur - s.fixed) * SWAP_NOTIONAL * annuity;
}

/** Kvartalsvis nettobetalning och stängning vid förfall. */
export function settleSwaps(w: World): World {
  if (!w.accounts.some((a) => a.derivs?.some((p) => p.kind === 'swap'))) return w;
  const quarter = w.day % DAYS_PER_QUARTER === 0;
  const accounts = w.accounts.map((acc) => {
    if (!acc.derivs?.some((p) => p.kind === 'swap')) return acc;
    let cash = acc.cashSEK, gains = acc.realizedGainsYTD;
    const derivs = acc.derivs.filter((p) => {
      if (p.kind !== 'swap') return true;
      const s = parseSwapKey(p.key);
      if (!s) return false;
      if (quarter && w.day > s.startDay && w.day <= maturityDay(s)) {
        const floating = w.macro.perCountry[s.country].policyRate + STIBOR_SPREAD;
        // Första perioden betalas i proportion till hur länge swappen har funnits.
        const held = Math.min(DAYS_PER_QUARTER, w.day - s.startDay) / DAYS_PER_QUARTER;
        const pay = p.qty * (floating - s.fixed) * SWAP_NOTIONAL / 4 * held;
        cash += pay;
        gains += pay;
      }
      return w.day < maturityDay(s);
    });
    return { ...acc, derivs, cashSEK: cash, realizedGainsYTD: gains };
  });
  return { ...w, accounts };
}
