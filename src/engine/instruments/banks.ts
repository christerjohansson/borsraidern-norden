/** Banker och försäkringsbolag: balansräkning, kapitalkrav, kreditförluster och skador. */
import { mortgageLossMult } from '../housing';
import type { CompanyState, MacroState, World } from '../types';
import type { BankAllocation, BankBook } from './types';

/** Kärnprimärkapital måste vara minst 10 % av riskvägda tillgångar. */
export const CT1_MIN = 0.1;
/** Uppsagda lån ska lösas inom 63 börsdagar. */
export const LOAN_CALL_DAYS = 63;
const RISK_WEIGHT: BankAllocation = { govBonds: 0, mortgages: 0.25, consumer: 0.75, corporate: 1, highYield: 1.5 };
const LOSS_RATE: BankAllocation = { govBonds: 0, mortgages: 0.001, consumer: 0.025, corporate: 0.006, highYield: 0.04 };
/** Utlåningspåslag per kategori som multipel av bankens marginal (+ fast påslag). */
const MARGIN_MULT: BankAllocation = { govBonds: 0, mortgages: 0.5, consumer: 3, corporate: 1, highYield: 2.5 };
const CATS = ['govBonds', 'mortgages', 'consumer', 'corporate', 'highYield'] as const;

export const riskWeighted = (b: BankBook) => CATS.reduce((s, k) => s + b[k] * RISK_WEIGHT[k], 0);
export const coreTier1 = (b: BankBook, equity: number) => equity / Math.max(1, riskWeighted(b));
export const paysDividend = (c: CompanyState) => !c.bank || c.sector !== 'bank' || coreTier1(c.bank, c.equity) >= CT1_MIN;
export const totalAssets = (b: BankBook) => b.cash + CATS.reduce((s, k) => s + b[k], 0);

/**
 * Ett kvartal för en bank eller ett försäkringsbolag. catastrophe 0–1 = andel av ett svårt skadeår (storm, översvämning).
 * Returnerar ombalanserad bok och kvartalets resultat före skatt (lokal valuta).
 */
export function bankQuarter(c: CompanyState, m: MacroState, catastrophe: number): { book: BankBook; result: number } {
  const b0 = c.bank!;
  const r = m.perCountry[c.country].policyRate, gdp = m.perCountry[c.country].gdpGrowth;
  const cycle = Math.min(5, Math.max(0.3, 1 - 40 * (gdp - 0.018)));
  const invested = CATS.reduce((s, k) => s + b0[k], 0);
  // Ombalansera 25 % per kvartal mot vald allokering; boken växer med ekonomin.
  const growth = 1 + Math.max(-0.02, gdp + 0.02) / 4;
  const book: BankBook = { ...b0, deposits: b0.deposits * growth, cash: b0.cash * growth };
  for (const k of CATS) book[k] = (b0[k] + (invested * b0.allocation[k] - b0[k]) * 0.25) * growth;
  let income = book.cash * Math.max(0, r - 0.005);
  let losses = 0;
  for (const k of CATS) {
    const rate = k === 'govBonds' ? r + 0.005 : r + b0.lendingMargin * MARGIN_MULT[k] + (k === 'highYield' ? 0.03 : 0);
    income += book[k] * rate;
    losses += book[k] * LOSS_RATE[k] * cycle * (k === 'mortgages' ? mortgageLossMult(m, c.country) : 1);
  }
  let result: number;
  if (c.sector === 'forsakring') {
    const premiums = book.deposits * 0.12;
    const claims = premiums * (0.72 + 0.9 * catastrophe);
    const costs = premiums * 0.18;
    result = (premiums - claims - costs + income - losses) / 4;
  } else {
    const funding = book.deposits * Math.max(0, r) * 0.6;
    const costs = totalAssets(book) * 0.007;
    result = (income - funding - costs - losses) / 4;
  }
  return { book, result };
}

/** Kvartalsvis: bankens resultat styr bolagets rullande rörelseresultat. */
export function applyBankQuarter(c: CompanyState, m: MacroState, catastrophe: number): CompanyState {
  if (!c.bank || c.status === 'bankrupt') return c;
  const { book, result } = bankQuarter(c, m, catastrophe);
  const annual = result * 4;
  const ttmEbit = c.ttmEbit * 0.5 + annual * 0.5;
  return { ...c, bank: book, ttmEbit, ebit: c.ttmRevenue > 0 ? ttmEbit * (c.revenue / c.ttmRevenue) : ttmEbit };
}

/** Största noterade banken i ett land (standardlångivare). */
export function defaultLender(w: Pick<World, 'companies'>, country = 'SE'): string | undefined {
  const banks = w.companies.filter((c) => c.sector === 'bank' && c.status !== 'bankrupt');
  const pick = (list: CompanyState[]) => [...list].sort((a, b) => b.marketCap - a.marketCap)[0]?.id;
  return pick(banks.filter((c) => c.country === country)) ?? pick(banks);
}
