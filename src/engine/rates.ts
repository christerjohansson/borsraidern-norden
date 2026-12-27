/** Räntekostnad för bolag: rörlig ränta, räntebindning via swap och fastighetsbolagens bundna andel. */
import type { CompanyState, MacroState } from './types';

/** Standardmarginal över styrräntan för bolagslån. */
export const LOAN_MARGIN = 0.02;

/** Bolagets genomsnittliga låneränta per år. */
export function interestRate(c: CompanyState, m: MacroState): number {
  const r = m.perCountry[c.country].policyRate;
  const b = c.property;
  if (b) return b.fixedShare * b.fixedRate + (1 - b.fixedShare) * (r + b.margin);
  const f = c.rateFix;
  if (f && m.day < f.untilDay) return f.share * f.rate + (1 - f.share) * (r + LOAN_MARGIN);
  return r + LOAN_MARGIN;
}
