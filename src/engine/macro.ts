import type { Country, CountryMacro, Currency, MacroState, SectorId } from './types';
import type { Rng } from './rng';
import { createRng } from './rng';
import { stepCrypto } from './instruments/crypto';
import { SECTORS } from '../data/sectors';

const COUNTRIES: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];
const CYCLE_DAYS = 252 * 7; // ungefär sju år per konjunkturcykel
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const START: Record<Country, CountryMacro> = {
  SE: { gdpGrowth: 0.015, inflation: 0.02, policyRate: 0.0175, cyclePhase: 0.4 },
  FI: { gdpGrowth: 0.01, inflation: 0.02, policyRate: 0.02, cyclePhase: 0.3 },
  DK: { gdpGrowth: 0.02, inflation: 0.02, policyRate: 0.0175, cyclePhase: 0.5 },
  NO: { gdpGrowth: 0.015, inflation: 0.03, policyRate: 0.04, cyclePhase: 0.6 },
  IS: { gdpGrowth: 0.02, inflation: 0.04, policyRate: 0.075, cyclePhase: 0.7 },
};
const INFL_TARGET: Record<Country, number> = { SE: 0.02, FI: 0.02, DK: 0.02, NO: 0.02, IS: 0.025 };
export const NEUTRAL_RATE: Record<Country, number> = { SE: 0.0225, FI: 0.02, DK: 0.02, NO: 0.03, IS: 0.05 };
const FX0: Record<Currency, number> = { SEK: 1, EUR: 11.0, DKK: 1.475, NOK: 0.95, ISK: 0.078 };

export function initialMacro(): MacroState {
  return {
    day: 0,
    perCountry: structuredClone(START),
    fx: { ...FX0 },
    commodities: { oil: 70, gold: 3000, copper: 9500, electricity: 0.6, salmon: 85 },
    usdSEK: 10.5,
    crypto: { btc: 95_000, eth: 3_500 },
    sentiment: 0.1,
    sectorDemand: Object.fromEntries(SECTORS.map((s) => [s.id, 1])) as Record<SectorId, number>,
    housing: initialHousing(),
  };
}

export function initialHousing(): Record<Country, { index: number; peak: number }> {
  return Object.fromEntries(COUNTRIES.map((c) => [c, { index: 100, peak: 100 }])) as Record<Country, { index: number; peak: number }>;
}

/** Räntan som Taylorregeln pekar mot för ett land. */
export function taylorRate(c: Country, p: Pick<CountryMacro, 'inflation' | 'gdpGrowth'>): number {
  return NEUTRAL_RATE[c] + 1.5 * (p.inflation - INFL_TARGET[c]) + 0.5 * (p.gdpGrowth - 0.018);
}

/** Ett börsdagssteg för makroekonomin. Med frozen ligger styrräntan still (centralbankerna beslutar). */
export function stepMacro(m: MacroState, rng: Rng, frozen = false): MacroState {
  const global = rng.normal();
  const perCountry = {} as Record<Country, CountryMacro>;
  for (const c of COUNTRIES) {
    const p = m.perCountry[c];
    const cyclePhase = (p.cyclePhase + (2 * Math.PI) / CYCLE_DAYS * (1 + 0.3 * rng.normal())) % (2 * Math.PI);
    const cycle = Math.sin(cyclePhase);
    // Tillväxt dras mot trend + cykel, med gemensam och lokal chock.
    const target = 0.018 + 0.035 * cycle - 1.2 * Math.max(0, p.policyRate - NEUTRAL_RATE[c]);
    const gdpGrowth = clamp(p.gdpGrowth + (target - p.gdpGrowth) * 0.02 + 0.002 * (0.7 * global + 0.7 * rng.normal()), -0.08, 0.08);
    // Inflation följer resursutnyttjande med eftersläpning.
    const inflTarget = INFL_TARGET[c] + 0.5 * (gdpGrowth - 0.018) + 0.00002 * (m.commodities.oil - 70);
    const inflation = clamp(p.inflation + (inflTarget - p.inflation) * 0.01 + 0.0006 * rng.normal(), -0.03, 0.15);
    // Centralbanken följer Taylorregel, i små steg.
    const taylor = taylorRate(c, { inflation, gdpGrowth });
    const policyRate = frozen ? p.policyRate : clamp(p.policyRate + (taylor - p.policyRate) * 0.01, -0.01, 0.12);
    perCountry[c] = { gdpGrowth, inflation, policyRate, cyclePhase };
  }
  // Finland följer ECB: samma ränta som euroområdet, här approximerat med FI självt.
  const fx = { ...m.fx };
  for (const cur of ['EUR', 'DKK', 'NOK', 'ISK'] as Currency[]) {
    const drift = (Math.log(FX0[cur]) - Math.log(fx[cur])) * 0.003;
    const vol = cur === 'DKK' ? 0.002 : cur === 'ISK' ? 0.008 : 0.006;
    fx[cur] = fx[cur] * Math.exp(drift + vol * rng.normal() * Math.sqrt(1));
  }
  fx.DKK = fx.EUR / 7.46 * Math.exp(0.001 * rng.normal()); // DKK-pegg mot euro
  const commodities = {
    oil: Math.max(10, m.commodities.oil * Math.exp((Math.log(75) - Math.log(m.commodities.oil)) * 0.004 + 0.022 * rng.normal())),
    gold: Math.max(200, m.commodities.gold * Math.exp(0.0002 + 0.011 * rng.normal())),
    copper: Math.max(1000, m.commodities.copper * Math.exp((Math.log(9500) - Math.log(m.commodities.copper)) * 0.003 + 0.015 * rng.normal())),
    electricity: Math.max(0.02, m.commodities.electricity * Math.exp((Math.log(0.6) - Math.log(m.commodities.electricity)) * 0.02 + 0.05 * rng.normal())),
    salmon: m.commodities.salmon,
  };
  // Lax och dollar slumpas i en egen ström så att huvudströmmen (och alla tidigare spel) är oförändrad.
  const side = createRng(((m.day + 1) * 2654435761 + Math.round(m.commodities.oil * 1000)) >>> 0);
  const salmon0 = m.commodities.salmon ?? 85, usd0 = m.usdSEK ?? 10.5;
  commodities.salmon = Math.max(20, salmon0 * Math.exp((Math.log(85) - Math.log(salmon0)) * 0.005 + 0.02 * side.normal()));
  const usdSEK = usd0 * Math.exp((Math.log(10.5) - Math.log(usd0)) * 0.003 + 0.006 * side.normal());
  const avgGrowth = COUNTRIES.reduce((a, c) => a + perCountry[c].gdpGrowth, 0) / COUNTRIES.length;
  const sentiment = clamp(m.sentiment + (avgGrowth * 12 - m.sentiment) * 0.02 + 0.04 * global, -1, 1);
  const sectorDemand = { ...m.sectorDemand };
  for (const s of SECTORS) sectorDemand[s.id] = clamp(sectorDemand[s.id] + (1 - sectorDemand[s.id]) * 0.01 + 0.004 * rng.normal(), 0.5, 1.6);
  return { day: m.day + 1, perCountry, fx, commodities, usdSEK, crypto: stepCrypto(m), sentiment, sectorDemand, ...(m.housing ? { housing: m.housing } : {}) };
}
