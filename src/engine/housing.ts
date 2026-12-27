/** Bostadspriser: ett index per land som drivs av tillväxt, inflation och räntan mot den neutrala nivån. */
import type { Country, HousingState, MacroState } from './types';
import { createRng } from './rng';
import { NEUTRAL_RATE, initialHousing } from './macro';

const COUNTRIES: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];
/** Hur hårt priserna reagerar på räntan över neutral nivå (per procentenhet och år). */
const RATE_SENS = 8;

/** Dagligt steg med egen slumpström (huvudströmmen påverkas inte). */
export function stepHousing(m: MacroState, day: number): MacroState {
  const h0 = m.housing ?? initialHousing();
  const housing = {} as Record<Country, HousingState>;
  COUNTRIES.forEach((c, i) => {
    const p = m.perCountry[c];
    const drift = Math.max(-0.25, Math.min(0.25, p.gdpGrowth + p.inflation - RATE_SENS * (p.policyRate - NEUTRAL_RATE[c])));
    const noise = 0.002 * createRng((day * 40503 + i * 977 + 11) >>> 0).normal();
    const index = Math.max(5, h0[c].index * Math.exp(drift / 252 + noise));
    housing[c] = { index, peak: Math.max(h0[c].peak, index) };
  });
  return { ...m, housing };
}

/** Fall från toppen (0–1). */
export function housingDrawdown(m: MacroState, c: Country): number {
  const h = m.housing?.[c];
  return h && h.peak > 0 ? Math.max(0, 1 - h.index / h.peak) : 0;
}

/** Multiplikator på bankernas förluster på bolån: 1 + 10·max(0, fall − 10 %). */
export const mortgageLossMult = (m: MacroState, c: Country) => 1 + 10 * Math.max(0, housingDrawdown(m, c) - 0.1);
/** Påslag på bostadsobligationernas spread: 0,4 % + 2·max(0, fall − 10 %). */
export const coveredSpread = (m: MacroState) => 0.004 + 0.02 * Math.max(0, housingDrawdown(m, 'SE') - 0.1);
