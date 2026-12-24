/** Skapar startläget för instrument: statsobligationer, bostadsobligationer, fonder och bankböcker. */
import type { CompanyState, Country, Currency, MacroState } from '../types';
import { TRADING_DAYS_PER_YEAR } from '../types';
import type { BankAllocation, BankBook, BondIssue, Fund } from './types';
import { marketCapLocal } from '../company';
import { toSEK } from '../money';

const COUNTRIES: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];
const CUR: Record<Country, Currency> = { SE: 'SEK', FI: 'EUR', DK: 'DKK', NO: 'NOK', IS: 'ISK' };
const NAMES: Record<Country, string> = { SE: 'Sverige', FI: 'Finland', DK: 'Danmark', NO: 'Norge', IS: 'Island' };
/** Löptidspremie: 0,1 %/år, max 1,5 %. */
export const termPremium = (years: number) => Math.min(0.015, 0.001 * years);

export function initBonds(m: MacroState, day = 0): BondIssue[] {
  const out: BondIssue[] = [];
  for (const c of COUNTRIES) for (const years of [2, 5, 10]) {
    out.push({ id: `gov-${c.toLowerCase()}-${years}`, issuer: `GOV-${c}`, currency: CUR[c], coupon: Math.max(0.0025, m.perCountry[c].policyRate + termPremium(years)), issueDay: day, maturityDay: day + years * TRADING_DAYS_PER_YEAR, faceSEK: 1000, outstanding: 1e7 });
  }
  out.push({ id: 'bost-se-5', issuer: 'BOST-SE', currency: 'SEK', coupon: m.perCountry.SE.policyRate + termPremium(5) + 0.004, issueDay: day, maturityDay: day + 5 * TRADING_DAYS_PER_YEAR, faceSEK: 1000, outstanding: 1e7 });
  return out;
}

const FUND_SIZE_SEK = 1e9;
function indexFund(id: string, name: string, kind: Fund['kind'], members: CompanyState[], m: MacroState, fee: number, extra: Partial<Fund> = {}): Fund {
  const listed = members.filter((c) => c.status === 'listed');
  const total = listed.reduce((s, c) => s + toSEK(marketCapLocal(c), c.currency, m), 0) || 1;
  const holdings = listed.map((c) => {
    const sc = c.shareClasses.find((s) => s.listed) ?? c.shareClasses[0];
    const weightSEK = (toSEK(marketCapLocal(c), c.currency, m) / total) * FUND_SIZE_SEK;
    return { companyId: c.id, cls: sc.cls, qty: weightSEK / toSEK(c.price, c.currency, m) };
  });
  return { id, name, kind, fee, navSEK: 100, units: FUND_SIZE_SEK / 100, holdings, cashSEK: 0, startNavSEK: 100, yearStartNavSEK: 100, ...extra };
}

export function initFunds(companies: CompanyState[], m: MacroState): Fund[] {
  const funds: Fund[] = [indexFund('fnd-norden', 'Norden Index', 'index', companies, m, 0.002)];
  for (const c of COUNTRIES) funds.push(indexFund(`fnd-${c.toLowerCase()}`, `${NAMES[c]} Index`, 'index', companies.filter((x) => x.country === c), m, 0.003, { country: c }));
  for (const s of ['bank', 'it', 'fastighet'] as const) funds.push(indexFund(`fnd-${s}`, `Norden ${s === 'bank' ? 'Bank' : s === 'it' ? 'Teknik' : 'Fastighet'}`, 'sektor', companies.filter((x) => x.sector === s), m, 0.008, { sector: s }));
  const empty = (id: string, name: string, kind: Fund['kind'], fee: number): Fund => ({ id, name, kind, fee, navSEK: 100, units: FUND_SIZE_SEK / 100, holdings: [], cashSEK: FUND_SIZE_SEK, startNavSEK: 100, yearStartNavSEK: 100 });
  funds.push(empty('fnd-ranta', 'Nordisk Räntefond', 'ranta', 0.002), empty('fnd-bull3', 'BULL NORDEN X3', 'bull3', 0.015), empty('fnd-bear3', 'BEAR NORDEN X3', 'bear3', 0.015));
  return funds;
}

const BANK_ALLOC: BankAllocation = { govBonds: 0.15, mortgages: 0.45, consumer: 0.08, corporate: 0.27, highYield: 0.05 };
const INS_ALLOC: BankAllocation = { govBonds: 0.5, mortgages: 0.1, consumer: 0.05, corporate: 0.25, highYield: 0.1 };

/** Bankbok för banker (tillgångar ≈ 12,5 × eget kapital) och försäkringsbolag (≈ 5 ×). */
export function initBank(c: CompanyState): BankBook | undefined {
  if (c.sector !== 'bank' && c.sector !== 'forsakring') return undefined;
  const isBank = c.sector === 'bank';
  const equity = Math.max(c.equity, 1);
  const assets = equity * (isBank ? 12.5 : 5);
  const alloc = isBank ? BANK_ALLOC : INS_ALLOC;
  const invested = assets * 0.95;
  return {
    cash: assets * 0.05,
    govBonds: invested * alloc.govBonds, mortgages: invested * alloc.mortgages, consumer: invested * alloc.consumer,
    corporate: invested * alloc.corporate, highYield: invested * alloc.highYield,
    deposits: assets - equity, lendingMargin: isBank ? 0.02 : 0, allocation: { ...alloc },
  };
}
