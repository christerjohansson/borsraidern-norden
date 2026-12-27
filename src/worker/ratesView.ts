/** Räntor till gränssnittet: centralbanker, bostadspriser, swappar, rapportkalender och fastighetsnyckeltal. */
import type { CompanyState, Country, MacroState, World } from '../engine/types';
import { swapRate } from '../engine/centralBank';
import { currentSwapKey, SWAP_YEARS } from '../engine/instruments/swaps';
import { housingDrawdown } from '../engine/housing';
import { ltv, icr, inBreach, navLocal, LTV_MAX, ICR_MIN } from '../engine/property';
import { interestRate } from '../engine/rates';

const COUNTRIES: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];

export interface BankRateRow {
  country: Country; name: string; rate: number; shadowRate: number; nextDecisionDay: number; daysToDecision: number; path: number[];
  lastDecision?: { day: number; rate: number; expected: number; surprise: number };
}
export interface SwapRow { country: Country; years: number; rate: number; key: string }
export interface RatesView { banks: BankRateRow[]; housing: Record<Country, { index: number; drawdown: number }>; swaps: SwapRow[] }
export interface ReportRow { companyId: string; name: string; ticker: string; day: number; consensus: number; currency: string; mine: boolean }
export interface PropertyView {
  valueLocal: number; nav: number; ltv: number; icr: number; yieldReq: number; fixedShare: number; fixedRate: number; interestRate: number;
  ltvMax: number; icrMin: number; breach: boolean; breachQuarters: number; ladder: { day: number; amount: number }[];
}

export function ratesView(w: World): RatesView {
  const banks = (w.centralBanks ?? []).map((b) => ({
    country: b.country, name: b.name, rate: w.macro.perCountry[b.country].policyRate, shadowRate: b.shadowRate,
    nextDecisionDay: b.nextDecisionDay, daysToDecision: b.nextDecisionDay - w.day, path: b.path,
    ...(b.lastDecision ? { lastDecision: b.lastDecision } : {}),
  }));
  const housing = Object.fromEntries(COUNTRIES.map((c) => [c, { index: w.macro.housing?.[c]?.index ?? 100, drawdown: housingDrawdown(w.macro, c) }])) as RatesView['housing'];
  const swaps = COUNTRIES.flatMap((country) => SWAP_YEARS.map((years) => ({ country, years, rate: swapRate(w, country, years), key: currentSwapKey(w, country, years) })));
  return { banks, housing, swaps };
}

/** Rapporter som publiceras de närmaste dagarna, i datumordning. */
export function reportCalendar(w: World, days = 15, mine: Set<string> = new Set()): ReportRow[] {
  return w.companies
    .filter((c) => c.status === 'listed' && c.pendingReport && c.pendingReport.publishDay > w.day && c.pendingReport.publishDay <= w.day + days)
    .map((c) => ({ companyId: c.id, name: c.name, ticker: c.ticker, day: c.pendingReport!.publishDay, consensus: c.pendingReport!.consensus, currency: c.currency, mine: mine.has(c.id) }))
    .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name, 'sv'));
}

export function propertyView(c: CompanyState, m: MacroState): PropertyView | undefined {
  const b = c.property;
  if (!b) return undefined;
  const byYear = new Map<number, number>();
  for (const l of b.ladder) byYear.set(l.day, (byYear.get(l.day) ?? 0) + l.amount);
  return {
    valueLocal: b.valueLocal, nav: navLocal(c), ltv: ltv(c), icr: icr(c, m), yieldReq: b.yieldReq, fixedShare: b.fixedShare, fixedRate: b.fixedRate,
    interestRate: interestRate(c, m), ltvMax: LTV_MAX, icrMin: ICR_MIN, breach: inBreach(c, m), breachQuarters: b.breachQuarters,
    ladder: [...byYear.entries()].sort((a, z) => a[0] - z[0]).map(([day, amount]) => ({ day, amount })),
  };
}
