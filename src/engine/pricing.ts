import type { CompanyState, MacroState } from './types';
import type { Rng } from './rng';
import { totalShares } from './company';

export const MIN_PRICE = 0.01;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Verkligt värde per aktie: EV/EBIT-multipel kalibrerad från startvärderingen,
 * justerad för ränta och sentiment, minus aktuell nettoskuld.
 */
export function fairValuePerShare(c: CompanyState, m: MacroState): number {
  const rate = m.perCountry[c.country].policyRate;
  const rateAdj = (0.025 + 0.05) / (rate + 0.05);
  const sentAdj = 1 + 0.25 * m.sentiment;
  let ev: number;
  if (c.ebit > 0) {
    const mult = clamp((c.marketCap + c.netDebt) / c.ebit, 4, 60);
    ev = Math.max(c.ttmEbit, 0) * mult * rateAdj * sentAdj;
    if (c.ttmEbit <= 0) ev = c.ttmRevenue * 0.15 * sentAdj; // förlustbolag värderas lågt på försäljning
  } else {
    const ps = clamp((c.marketCap + c.netDebt) / c.revenue, 0.1, 50);
    ev = c.ttmRevenue * ps * rateAdj * sentAdj;
  }
  const netDebtNow = c.debt - c.cash;
  let equityValue = Math.max(ev - netDebtNow, c.ttmRevenue * 0.01, 1);
  // Fastighetsbolag värderas till hälften mot substansvärdet (fastigheter minus skulder).
  const p = c.property;
  if (p && p.nav0 > 0) equityValue *= 0.5 + 0.5 * Math.max(0, p.valueLocal - c.debt + c.cash) / p.nav0;
  const invest = c.investValueLocal ?? 0;
  return Math.max(MIN_PRICE, (Math.max(equityValue + invest, 1) / totalShares(c)) * (1 + clamp(c.newsDrift, -0.5, 0.5)));
}

/** Daglig volatilitet: högre i illikvida bolag. */
export const dailyVol = (c: CompanyState) => 0.012 + 0.00001 / c.dailyLiquidity;

/**
 * Ny kurs efter en börsdag. `netOrderFlow` = nettoköp som andel av aktierna (negativt = sälj).
 */
export function stepPrice(c: CompanyState, fair: number, m: MacroState, rng: Rng, netOrderFlow: number): number {
  const pull = 0.012 * (Math.log(fair) - Math.log(c.price));
  const noise = dailyVol(c) * rng.normal();
  const impact = clamp((netOrderFlow / c.dailyLiquidity) * 0.01, -0.25, 0.25);
  const mood = 0.0004 * m.sentiment;
  const r = clamp(pull + noise + impact + mood, -0.4, 0.4);
  const p = c.price * Math.exp(r);
  return Number.isFinite(p) ? Math.max(MIN_PRICE, p) : MIN_PRICE;
}
