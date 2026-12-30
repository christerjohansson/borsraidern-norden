import { interestRate } from './rates';
import type { CompanySeed, CompanyState, ListName, MacroState, QuarterlyReport } from './types';
import type { Rng } from './rng';
import { SECTOR_BY_ID } from '../data/sectors';
import { RULES } from '../data/rules';
import { RD_DECAY, BRAND_DECAY } from './group';

const LIQUIDITY: Record<ListName, number> = { Large: 0.004, Mid: 0.002, Small: 0.001, FirstNorth: 0.0005, Growth: 0.0005 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const totalShares = (c: { shareClasses: { shares: number }[] }) => c.shareClasses.reduce((a, s) => a + s.shares, 0);
export const marketCapLocal = (c: CompanyState) => c.price * totalShares(c);

export function initCompany(seed: CompanySeed): CompanyState {
  const price = seed.marketCap / totalShares(seed);
  const cash = Math.max(seed.revenue * 0.05, -seed.netDebt + seed.revenue * 0.05);
  const debt = Math.max(0, cash + seed.netDebt);
  return {
    ...seed,
    price,
    history: [price],
    cash,
    debt,
    equity: seed.marketCap * 0.45,
    ttmRevenue: seed.revenue,
    ttmEbit: seed.ebit,
    ttmNetIncome: Math.max(-seed.revenue, (seed.ebit - Math.max(0, seed.netDebt) * 0.04) * (1 - RULES[seed.country].corporateTax)),
    status: 'listed',
    controllerId: null,
    dailyLiquidity: LIQUIDITY[seed.list],
    distressQuarters: 0,
    newsDrift: 0,
    highestPaid: {},
    policy: { payoutRatio: initialPayout(seed), rdPct: SECTOR_BY_ID[seed.sector].baseRd, marketingPct: SECTOR_BY_ID[seed.sector].baseMarketing, autopilot: false },
    ceo: { name: 'Nuvarande VD', skill: 0 },
    rdStock: (SECTOR_BY_ID[seed.sector].baseRd * seed.revenue) / RD_DECAY,
    brandStock: (SECTOR_BY_ID[seed.sector].baseMarketing * seed.revenue) / BRAND_DECAY,
    restructuring: null,
    investAccountId: null,
    investValueLocal: 0,
    lastCostProgramDay: -1e9,
  };
}

function initialPayout(seed: CompanySeed): number {
  const ni = (seed.ebit - Math.max(0, seed.netDebt) * 0.04) * (1 - RULES[seed.country].corporateTax);
  const eps = ni / totalShares(seed);
  return eps > 0 ? clamp(seed.dividendPerShare / eps, 0, 1) : 0.3;
}

/** Målmarginal: bolagets ursprungliga marginal, pressad i lågkonjunktur för cykliska bolag, plus VD och omstrukturering. */
const EXPOSURE: Partial<Record<CompanyState['sector'], (m: MacroState) => number>> = {
  olja: (m) => 0.3 * (m.commodities.oil / 75 - 1),
  ravaror: (m) => 0.2 * (m.commodities.copper / 9500 - 1),
  energi: (m) => 0.15 * (m.commodities.electricity / 0.6 - 1),
  livsmedel: (m) => 0.05 * ((m.commodities.salmon ?? 85) / 85 - 1),
  sjofart: (m) => -0.08 * (m.commodities.oil / 75 - 1),
  transport: (m) => -0.06 * (m.commodities.oil / 75 - 1),
};
/** Råvarupriset påverkar marginalen; säkringsandelen (terminer) tar bort motsvarande del. */
export function commodityMarginEffect(c: CompanyState, m: MacroState): number {
  const f = EXPOSURE[c.sector];
  if (!f) return 0;
  const h = Math.min(1, Math.max(0, c.policy.hedge ?? 0));
  return h >= 1 ? 0 : f(m) * (1 - h);
}

function targetMargin(c: CompanyState, m: MacroState): number {
  const s = SECTOR_BY_ID[c.sector];
  const base = c.revenue > 0 ? c.ebit / c.revenue : s.typiskMarginal;
  const gdp = m.perCountry[c.country].gdpGrowth;
  const restructuring = c.restructuring && m.day >= c.restructuring.startsDay ? c.restructuring.marginGain : 0;
  return clamp(base + s.cykliskhet * (gdp - 0.018) * 1.5 + 0.01 * c.ceo.skill + 0.005 * boardSkillOf(c) + restructuring + commodityMarginEffect(c, m), -0.5, 0.8);
}

/** Merkostnad för FoU och marknadsföring över branschnormal, som andel av omsättningen. */
export const excessBudgetPct = (c: CompanyState) => {
  const s = SECTOR_BY_ID[c.sector];
  return c.policy.rdPct - s.baseRd + c.policy.marketingPct - s.baseMarketing;
};

/** Ett börsdagssteg för bolagets fundamenta (rullande 12-månaderssiffror). */
export function stepFundamentals(c: CompanyState, m: MacroState, rng: Rng): CompanyState {
  if (c.status !== 'listed' && c.status !== 'delisted') return c;
  const s = SECTOR_BY_ID[c.sector];
  const gdp = m.perCountry[c.country].gdpGrowth;
  const demand = m.sectorDemand[c.sector] ?? 1;
  // FoU- och varumärkeskapital byggs upp av budgeten och skrivs av över tid.
  const rdStock = Math.max(0, c.rdStock + (c.policy.rdPct * c.ttmRevenue - RD_DECAY * c.rdStock) / 252);
  const brandStock = Math.max(0, c.brandStock + (c.policy.marketingPct * c.ttmRevenue - BRAND_DECAY * c.brandStock) / 252);
  const rdIntensity = c.ttmRevenue > 0 ? (rdStock * RD_DECAY) / c.ttmRevenue : 0;
  const brandIntensity = c.ttmRevenue > 0 ? (brandStock * BRAND_DECAY) / c.ttmRevenue : 0;
  const innovation = 0.6 * (rdIntensity - s.baseRd) + 0.4 * (brandIntensity - s.baseMarketing);
  const annualGrowth = s.trendTillvaxt + s.cykliskhet * (gdp - 0.018) * 4 + (demand - 1) * 0.5 + (m.perCountry[c.country].inflation - 0.02) * 0.5 + innovation + 0.01 * c.ceo.skill;
  const ttmRevenue = Math.max(c.revenue * 0.05, c.ttmRevenue * Math.exp(annualGrowth / 252 + 0.004 * rng.normal()));
  const excess = excessBudgetPct(c);
  const curMargin = c.ttmRevenue > 0 ? c.ttmEbit / c.ttmRevenue + excess : 0; // rörelsemarginal före extra budgetar
  const margin = curMargin + (targetMargin(c, m) - curMargin) * 0.01 + 0.0008 * rng.normal();
  const ttmEbit = ttmRevenue * (margin - excess);
  const interest = c.debt * interestRate(c, m);
  const pretax = ttmEbit - interest;
  const ttmNetIncome = pretax > 0 ? pretax * (1 - RULES[c.country].corporateTax) : pretax;
  const daily = ttmNetIncome / 252;
  const newsDrift = c.newsDrift * 0.97;
  return { ...c, ttmRevenue, ttmEbit, ttmNetIncome, cash: c.cash + daily, equity: c.equity + daily, newsDrift, rdStock, brandStock };
}

/** Kvartalsrapport baserad på rullande siffror (ren funktion). */
export function quarterlyReport(c: CompanyState, m: MacroState, day = 0): QuarterlyReport {
  const interest = c.debt * interestRate(c, m) / 4;
  const ebit = c.ttmEbit / 4;
  const pretax = ebit - interest;
  const netIncome = pretax > 0 ? pretax * (1 - RULES[c.country].corporateTax) : pretax;
  const eps = netIncome / totalShares(c);
  const expected = c.lastReport ? c.lastReport.netIncome : netIncome;
  const surprise = expected !== 0 ? clamp((netIncome - expected) / Math.abs(expected), -1, 1) : 0;
  const payout = netIncome > 0 ? c.policy.payoutRatio : 0;
  return { day, revenue: c.ttmRevenue / 4, ebit, netIncome, eps, dividendPerShare: Math.max(0, eps * payout * 4), surprise };
}

/** Kör kvartalsbokslut: rapport, konkurskontroll. */
export function applyQuarter(c: CompanyState, m: MacroState, day: number): { company: CompanyState; report: QuarterlyReport } {
  const report = quarterlyReport(c, m, day);
  const distressed = c.equity < 0 && c.cash < 0;
  const distressQuarters = distressed ? c.distressQuarters + 1 : 0;
  const status = distressQuarters >= 2 ? 'bankrupt' : c.status;
  return { company: { ...c, lastReport: report, distressQuarters, status, newsDrift: c.newsDrift + report.surprise * 0.05 }, report };
}

/** Styrelsens kompetens i egna bolag (v0.14). */
const boardSkillOf = (c: CompanyState) => (c.board?.members.length ? c.board.members.reduce((s, m) => s + m.skill, 0) / c.board.members.length : 0);
