/** Banker och försäkringsbolag: balansräkning, kapitalkrav, kreditförluster och skador. */
import { mortgageLossMult } from '../housing';
import type { CompanyState, MacroState, World } from '../types';
import type { BankAllocation, BankBook, InsuranceSettings } from './types';
import type { World as W } from '../types';
import { liquidate } from '../capital/restructure';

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
export const DEFAULT_INSURANCE: InsuranceSettings = { pace: 0, premium: 1, reinsurance: 0, equities: 0, prudence: 1 };
export const INSURANCE_LIMITS: Record<keyof InsuranceSettings, [number, number, string]> = {
  pace: [0, 0.3, 'Underwriting-takten'], premium: [0.8, 1.2, 'Premienivån'], reinsurance: [0, 0.6, 'Återförsäkringen'], equities: [0, 0.4, 'Aktieandelen'], prudence: [0.9, 1.2, 'Reservernas försiktighet'],
};
const insOf = (b: BankBook) => b.insurance ?? DEFAULT_INSURANCE;
const investedOf = (b: BankBook) => CATS.reduce((s, k) => s + b[k], 0);
/** Solvenskapitalkrav: försäkringsrisk efter återförsäkring plus marknadsrisk i placeringarna. */
export function solvencyCapital(b: BankBook): number {
  const ins = insOf(b), inv = investedOf(b) + b.cash;
  return Math.max(1, 0.25 * b.deposits * 0.12 * ins.premium * (1 - ins.reinsurance) + 0.39 * ins.equities * inv + 0.03 * (1 - ins.equities) * inv);
}
/** Solvenskvot: kapital delat med kapitalkravet. */
export const solvencyRatio = (c: CompanyState): number => (c.bank ? Math.max(0, c.equity) / solvencyCapital(c.bank) : Infinity);
export const paysDividend = (c: CompanyState) => !c.bank || (c.sector === 'bank' ? coreTier1(c.bank, c.equity) >= CT1_MIN : c.sector !== 'forsakring' || solvencyRatio(c) >= 1);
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
  const ins = insOf(b0);
  const isIns = c.sector === 'forsakring';
  // Försäkring: underwriting-takt och låga premier ger fler kunder. Bank: inlåningsräntan styr hur mycket inlåning som stannar.
  const extra = isIns ? (ins.pace + (1 - ins.premium)) / 4 : (b0.depositSpread ?? 0) * 20 / 4;
  const deposits = b0.deposits * growth * (1 + extra);
  // Inlåning som kommer in eller flyttar ut ändrar bankens kassa; saknas pengar lånar banken på marknaden.
  const book: BankBook = { ...b0, deposits, cash: b0.cash * growth + (isIns ? 0 : deposits - b0.deposits * growth) };
  for (const k of CATS) book[k] = (b0[k] + (invested * b0.allocation[k] - b0[k]) * 0.25) * growth;
  let income = book.cash >= 0 ? book.cash * Math.max(0, r - 0.005) : book.cash * (r + 0.015);
  let losses = 0;
  for (const k of CATS) {
    const rate = k === 'govBonds' ? r + 0.005 : r + b0.lendingMargin * MARGIN_MULT[k] + (k === 'highYield' ? 0.03 : 0);
    income += book[k] * rate;
    losses += book[k] * LOSS_RATE[k] * cycle * (k === 'mortgages' ? mortgageLossMult(m, c.country) : 1);
  }
  let result: number;
  if (isIns) {
    // Aktieandelen ger aktieavkastning i stället för ränta.
    const eqRet = 0.07 + 4 * (gdp - 0.018) + 0.1 * m.sentiment;
    income = income * (1 - ins.equities) + investedOf(book) * ins.equities * eqRet;
    const risk = book.deposits * 0.12;
    const premiums = risk * ins.premium;
    // Snabb tillväxt ger sämre riskurval.
    const claims = risk * (0.72 + 0.6 * Math.max(0, ins.pace - 0.05) + 0.9 * catastrophe);
    const ceded = premiums * ins.reinsurance * 1.1;
    const recovered = claims * ins.reinsurance;
    const costs = premiums * 0.18;
    // Försiktiga reserver: en del av skadorna reserveras extra nu och 25 % av bufferten släpps varje kvartal.
    const buffer0 = b0.reserveBuffer ?? 0;
    const added = (claims - recovered) * (ins.prudence - 1) / 4;
    const release = buffer0 * 0.25;
    const nextBuffer = buffer0 + added - release;
    if (nextBuffer !== 0 || b0.reserveBuffer !== undefined) book.reserveBuffer = nextBuffer;
    result = (premiums - ceded - (claims - recovered) - costs + income - losses) / 4 - added + release;
  } else {
    const funding = book.deposits * Math.max(0, r * 0.6 + (b0.depositSpread ?? 0));
    // Kostnaderna följer bankens tillgångar; lån på marknaden är ingen tillgång.
    const costs = (totalAssets(book) - Math.min(0, book.cash)) * 0.007;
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

/** Kvartalsvis tillsyn av försäkringsbolag: under 100 % stoppas utdelningen, under 50 % två kvartal i rad avvecklas bolaget. */
export function stepSolvency(w0: W): W {
  if (w0.day % 63 !== 0) return w0;
  let w = w0;
  for (const c of w0.companies.filter((x) => x.sector === 'forsakring' && x.bank && x.status !== 'bankrupt')) {
    const ratio = solvencyRatio(c);
    const low = ratio < 0.5 ? (c.solvencyLowQuarters ?? 0) + 1 : 0;
    if (low !== (c.solvencyLowQuarters ?? 0)) w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, solvencyLowQuarters: low } : x)) };
    if (low >= 2) {
      const r = liquidate(w, c.id);
      if (r.error) continue;
      w = { ...r.world, news: [...w.news, { day: w.day, title: `Finansinspektionen avvecklar ${c.name}`, body: 'Solvenskvoten har legat under 50 % i två kvartal. Bolaget avvecklas och ägarna får det som blir kvar.', companyId: c.id, tone: 'negativ' as const }].slice(-500) };
    } else if (ratio < 1) {
      w = { ...w, news: [...w.news, { day: w.day, title: `${c.name} under solvenskravet`, body: `Solvenskvoten är ${Math.round(ratio * 100)} %. Finansinspektionen kräver en plan, och bolaget får inte dela ut pengar förrän kvoten är över 100 %.`, companyId: c.id, tone: 'negativ' as const }].slice(-500) };
    }
  }
  return w;
}
