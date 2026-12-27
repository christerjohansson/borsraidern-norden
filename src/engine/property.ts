/** Fastighetsbolag: fastighetsvärde, belåningsgrad, räntetäckning, kovenanter och refinansiering. */
import type { CompanyState, MacroState, NewsItem, PropertyBook, World } from './types';
import { DAYS_PER_QUARTER } from './types';
import { termPremium } from './instruments/init';
import { creditSpread } from './instruments/bonds';
import { swapRate, STIBOR_SPREAD } from './centralBank';
import { interestRate, LOAN_MARGIN } from './rates';

export const LTV_MAX = 0.65;
/** Lägsta räntetäckningsgrad vid start. */
const ICR_START = 2;
export const ICR_MIN = 1.5;
/** Riskpremie över tioårsräntan i avkastningskravet. */
const YIELD_SPREAD = 0.025;
const LADDER_TRANCHES = 12;
const REFI_DAYS = 3 * 252;
const FORCED_SALE = 0.1;
const FORCED_DISCOUNT = 0.15;
const DISTRESS_DISCOUNT = 0.2;
const SELL_DISCOUNT = 0.05;
const BUY_PREMIUM = 0.03;

/** Avkastningskravet följer räntan till hälften: hyrorna räknas upp med inflationen och dämpar effekten. */
const YIELD_BETA = 0.5;
const baseYield = (c: CompanyState, m: MacroState) => YIELD_BETA * m.perCountry[c.country].policyRate + termPremium(10) + YIELD_SPREAD;
const noiOf = (c: CompanyState, b: PropertyBook) => Math.max(c.ttmEbit, 0.005 * b.valueLocal);

/** Startbok för ett fastighetsbolag; värdet kalibreras så att belåningsgraden blir 40–55 %. */
export function initPropertyBook(c: CompanyState, m: MacroState, day: number): PropertyBook | undefined {
  if (c.sector !== 'fastighet') return undefined;
  const noi = Math.max(c.ttmEbit, 1);
  let value = noi / 0.045;
  if (c.debt > 0) value = Math.min(c.debt / 0.4, Math.max(c.debt / 0.55, value));
  const yieldReq = noi / value;
  const r = m.perCountry[c.country].policyRate;
  // Startläge med räntetäckningsgrad minst 2: bolag med hög belåning eller hög ränta (Island, Norge)
  // har mer bunden, billigare skuld. Rabatten mot marknaden ligger kvar när räntan rullas.
  const floating = r + LOAN_MARGIN;
  const target = c.debt > 0 ? Math.min(floating, noi / (ICR_START * c.debt)) : floating;
  const fixedShare = target < floating ? 0.9 : 0.5;
  const fixedRate = Math.max(0.005, (target - (1 - fixedShare) * floating) / fixedShare);
  const marketFixed = r + termPremium(3) + LOAN_MARGIN;
  return {
    valueLocal: value, noi, yieldReq, yieldPremium: yieldReq - baseYield(c, m), nav0: Math.max(1, value - c.debt + c.cash),
    fixedShare, fixedRate, margin: LOAN_MARGIN, rateDiscount: Math.max(0, marketFixed - fixedRate),
    ladder: Array.from({ length: LADDER_TRANCHES }, (_, i) => ({ day: day + DAYS_PER_QUARTER * (i + 1), amount: c.debt / LADDER_TRANCHES })),
    breachQuarters: 0,
  };
}

export const ltv = (c: CompanyState) => (c.property && c.property.valueLocal > 0 ? c.debt / c.property.valueLocal : 0);
export function icr(c: CompanyState, m: MacroState): number {
  const interest = c.debt * interestRate(c, m);
  return interest > 0 ? Math.min(99, c.ttmEbit / interest) : 99;
}
export const inBreach = (c: CompanyState, m: MacroState) => !!c.property && (ltv(c) > LTV_MAX || icr(c, m) < ICR_MIN);
/** Substansvärde i bolagets valuta. */
export const navLocal = (c: CompanyState) => (c.property ? c.property.valueLocal - c.debt + c.cash : 0);

/** Dagligt steg: avkastningskravet följer räntan och värdeförändringen går till eget kapital. */
export function stepProperty(c: CompanyState, m: MacroState): CompanyState {
  const b = c.property;
  if (!b || c.status === 'bankrupt') return c;
  const target = baseYield(c, m) + b.yieldPremium;
  const yieldReq = Math.max(0.01, b.yieldReq + (target - b.yieldReq) * 0.02);
  const noi = noiOf(c, b);
  const valueLocal = noi / yieldReq;
  return { ...c, equity: c.equity + (valueLocal - b.valueLocal), property: { ...b, yieldReq, noi, valueLocal } };
}

/** Säljer en andel av fastigheterna med rabatt; köpeskillingen amorterar skulden. */
export function sellProperties(c: CompanyState, share: number, discount: number): CompanyState {
  const b = c.property!;
  const sold = b.valueLocal * share, proceeds = sold * (1 - discount);
  const repay = Math.min(c.debt, proceeds);
  return {
    ...c,
    debt: c.debt - repay, cash: c.cash + proceeds - repay, equity: c.equity - sold * discount,
    ttmEbit: c.ttmEbit * (1 - share), ttmRevenue: c.ttmRevenue * (1 - share),
    property: { ...b, valueLocal: b.valueLocal - sold, noi: b.noi * (1 - share) },
  };
}

/** Köper fastigheter till marknadens avkastningskrav, hälften lånefinansierat. */
export function buyProperties(c: CompanyState, amount: number, day: number): CompanyState {
  const b = c.property!;
  const cost = amount * (1 + BUY_PREMIUM), loan = cost * 0.5;
  const addNoi = amount * b.yieldReq;
  const k = c.ttmEbit > 0 ? (c.ttmEbit + addNoi) / c.ttmEbit : 1;
  return {
    ...c,
    debt: c.debt + loan, cash: c.cash - (cost - loan), equity: c.equity - amount * BUY_PREMIUM,
    ttmEbit: c.ttmEbit + addNoi, ttmRevenue: c.ttmRevenue * k,
    property: { ...b, valueLocal: b.valueLocal + amount, noi: b.noi + addNoi, ladder: [...b.ladder, { day: day + REFI_DAYS, amount: loan }] },
  };
}

/** Bunden ränta för en swap på `years` år, inklusive bolagets kreditmarginal. */
export const fixedAllIn = (w: Pick<World, 'macro' | 'centralBanks'>, c: CompanyState, years: number, margin = LOAN_MARGIN) =>
  swapRate(w, c.country, years) + margin - STIBOR_SPREAD;

/** Kvartalssteg: bunden ränta rullar, lån förfaller och refinansieras, kovenanterna prövas. */
export function propertyQuarter(w: World, c0: CompanyState): { world: World; news: NewsItem[] } {
  if (!c0.property || c0.status === 'bankrupt') return { world: w, news: [] };
  const news: NewsItem[] = [];
  const note = (title: string, body: string, tone: NewsItem['tone'] = 'negativ') =>
    news.push({ day: w.day, title, body, companyId: c0.id, tone, image: 'fastighet-kris' });
  let c = c0;
  let b = c.property!;
  // 1/12 av den bundna skulden räntesätts om varje kvartal (snittbindning tre år).
  // En del av den bundna skulden räntesätts om varje kvartal: 1/(4 × bindningstiden).
  const fy = b.fixedYears ?? 3, roll = 1 / (4 * fy);
  b = { ...b, fixedRate: b.fixedRate * (1 - roll) + Math.max(0.005, fixedAllIn(w, c, Math.min(10, fy), b.margin) - (b.rateDiscount ?? 0)) * roll };
  // Stegen följer skulden (lån kan ha tagits eller amorterats sedan förra kvartalet).
  const sum = b.ladder.reduce((s, l) => s + l.amount, 0);
  let ladder = sum > 0 ? b.ladder.map((l) => ({ ...l, amount: (l.amount * c.debt) / sum })) : c.debt > 0 ? [{ day: w.day + REFI_DAYS, amount: c.debt }] : [];
  const due = ladder.filter((l) => l.day <= w.day).reduce((s, l) => s + l.amount, 0);
  ladder = ladder.filter((l) => l.day > w.day);
  c = { ...c, property: { ...b, ladder } };
  if (due > 0) {
    const closed = w.macro.sentiment < -0.4 && creditSpread(c) > 0.06;
    if (!closed) {
      const spread = 0.008 + creditSpread(c);
      const margin = b.margin + (spread - b.margin) * Math.min(1, due / Math.max(1, c.debt));
      c = { ...c, property: { ...c.property!, margin, ladder: [...ladder, { day: w.day + REFI_DAYS, amount: due }] } };
    } else {
      const pay = Math.min(due, Math.max(0, c.cash));
      c = { ...c, cash: c.cash - pay, debt: c.debt - pay };
      const shortfall = due - pay;
      if (shortfall > 0) {
        const share = Math.min(0.9, shortfall / (1 - DISTRESS_DISCOUNT) / c.property!.valueLocal);
        c = sellProperties(c, share, DISTRESS_DISCOUNT);
        note(`${c.name} säljer fastigheter för att betala lån`, 'Obligationsmarknaden är stängd och kassan räcker inte. Fastigheterna säljs under bokfört värde.');
      } else {
        note(`${c.name} betalar förfallande lån med kassan`, 'Obligationsmarknaden är stängd för bolaget. Lånet kunde inte förlängas.', 'neutral');
      }
    }
  }
  // Kovenanter.
  const pb = c.property!;
  if (inBreach(c, w.macro)) {
    const q = pb.breachQuarters + 1;
    if (pb.breachQuarters === 0)
      note(`${c.name} bryter mot lånevillkoren`, `Belåningsgraden är ${(ltv(c) * 100).toFixed(0)} % och räntetäckningsgraden ${icr(c, w.macro).toFixed(1).replace('.', ',')} gånger. Långivarna kräver åtgärder.`);
    if (q >= 2) {
      const sold = sellProperties(c, FORCED_SALE, FORCED_DISCOUNT);
      c = { ...sold, property: { ...sold.property!, breachQuarters: 0 } };
      note(`${c.name} säljer fastigheter efter brutna lånevillkor`, `Långivarna tvingar fram en försäljning av ${FORCED_SALE * 100} % av beståndet till ${FORCED_DISCOUNT * 100} % rabatt.`);
    } else c = { ...c, property: { ...pb, breachQuarters: q } };
  } else if (pb.breachQuarters > 0) c = { ...c, property: { ...pb, breachQuarters: 0 } };
  return { world: { ...w, companies: w.companies.map((x) => (x.id === c.id ? c : x)) }, news };
}
