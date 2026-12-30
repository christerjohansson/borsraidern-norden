/** Värderingsverktyg: kassaflödesprognos fem år och nuvärdet av framtida kassaflöden. */
import type { CompanyState, MacroState } from './types';
import { RULES } from '../data/rules';
import { totalShares } from './company';

/** Tillväxten efter prognosåren (per år). */
export const TERMINAL_GROWTH = 0.02;
export interface Assumptions { revenue: number; margin: number; taxRate: number; netDebt: number; shares: number; growth: number; requiredReturn: number; reinvestment: number }
export interface Valuation { years: { year: number; revenue: number; ebit: number; fcf: number }[]; enterprise: number; equity: number; perShare: number }

export function dcfValue(a: Assumptions): Valuation {
  // Avkastningskravet måste ligga över den långsiktiga tillväxten, annars blir restvärdet oändligt.
  const r = Math.max(a.requiredReturn, TERMINAL_GROWTH + 0.01);
  const years = [1, 2, 3, 4, 5].map((t) => {
    const revenue = a.revenue * (1 + a.growth) ** t;
    const ebit = revenue * a.margin;
    return { year: t, revenue, ebit, fcf: ebit * (1 - a.taxRate) * (1 - a.reinvestment) };
  });
  const pv = years.reduce((s, y) => s + y.fcf / (1 + r) ** y.year, 0);
  const terminal = (years[4].fcf * (1 + TERMINAL_GROWTH)) / (r - TERMINAL_GROWTH) / (1 + r) ** 5;
  const enterprise = pv + terminal;
  const equity = enterprise - a.netDebt;
  return { years, enterprise, equity, perShare: a.shares > 0 ? equity / a.shares : 0 };
}

/** Startantaganden ur bolagets siffror: senaste årets omsättning och marginal, avkastningskrav = ränta + 6 %. */
export function defaultAssumptions(c: CompanyState, m: MacroState): Assumptions {
  return {
    revenue: c.ttmRevenue, margin: c.ttmRevenue > 0 ? c.ttmEbit / c.ttmRevenue : 0, taxRate: RULES[c.country].corporateTax,
    netDebt: c.debt - c.cash, shares: totalShares(c), growth: 0.03, requiredReturn: m.perCountry[c.country].policyRate + 0.06, reinvestment: 0.3,
  };
}
