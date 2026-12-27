/** Obligationer: stats-, bostads- och företagsobligationer samt konvertibler. */
import type { CompanyState, Country, World } from '../types';
import { TRADING_DAYS_PER_YEAR } from '../types';
import type { BondIssue } from './types';
import { termPremium } from './init';
import { blackScholes, historicalVol } from './options';
import { toSEK, fromSEK } from '../money';
import { coveredSpread } from '../housing';

/** Återvinning per nominellt belopp vid konkurs. */
export const RECOVERY = 0.4;
const SECTOR_PREMIUM: Partial<Record<CompanyState['sector'], number>> = { fastighet: 0.01, sjofart: 0.01, spel: 0.005, ravaror: 0.005 };

/** Kreditspread efter skuldsättning (räntebärande nettoskuld / rörelseresultat) och bransch. */
export function creditSpread(c: CompanyState): number {
  const p = c.property;
  if (p && p.valueLocal > 0) {
    // Fastighetsbolag bedöms på belåningsgrad; brutna lånevillkor ger ett kraftigt påslag.
    const ltv = c.debt / p.valueLocal;
    return Math.min(0.25, 0.012 + 0.08 * Math.max(0, ltv - 0.45) + (p.breachQuarters > 0 ? 0.03 : 0));
  }
  if (c.ttmEbit <= 0) return 0.1;
  const lev = Math.max(0, c.debt - c.cash) / c.ttmEbit;
  return Math.min(0.25, 0.005 + 0.02 * Math.max(0, lev - 1) + (SECTOR_PREMIUM[c.sector] ?? 0));
}

const yearsLeft = (w: World, b: BondIssue) => Math.max(0, (b.maturityDay - w.day) / TRADING_DAYS_PER_YEAR);
const issuerCompany = (w: World, b: BondIssue) => (b.issuer.startsWith('GOV-') || b.issuer === 'BOST-SE' ? undefined : w.companies.find((c) => c.id === b.issuer));
const countryOf = (w: World, b: BondIssue): Country => (b.issuer.startsWith('GOV-') ? (b.issuer.slice(4) as Country) : b.issuer === 'BOST-SE' ? 'SE' : issuerCompany(w, b)?.country ?? 'SE');

/** Marknadsränta för obligationen. */
export function bondYield(w: World, b: BondIssue): number {
  const base = w.macro.perCountry[countryOf(w, b)].policyRate + termPremium(yearsLeft(w, b));
  if (b.issuer.startsWith('GOV-')) return base;
  if (b.issuer === 'BOST-SE') return base + coveredSpread(w.macro);
  const c = issuerCompany(w, b);
  return base + (c ? creditSpread(c) : 0.1);
}

/** Pris per enhet (nominellt 1000 kr) utan konverteringsrätt. */
export function straightBondSEK(w: World, b: BondIssue): number {
  const c = issuerCompany(w, b);
  if (c?.status === 'bankrupt') return b.faceSEK * RECOVERY;
  if (w.day >= b.maturityDay) return b.faceSEK;
  const y = Math.max(-0.009, bondYield(w, b));
  let pv = 0;
  for (let d = b.issueDay + TRADING_DAYS_PER_YEAR; d <= b.maturityDay + 1e-9; d += TRADING_DAYS_PER_YEAR) {
    if (d <= w.day) continue;
    const t = (d - w.day) / TRADING_DAYS_PER_YEAR;
    pv += (b.faceSEK * b.coupon + (d + TRADING_DAYS_PER_YEAR > b.maturityDay ? b.faceSEK : 0)) / (1 + y) ** t;
  }
  return pv;
}

/** Pris per enhet i SEK; konvertibel = max(obligation + köpoption, konverteringsvärde). */
export function bondPriceSEK(w: World, b: BondIssue): number {
  const straight = straightBondSEK(w, b);
  const c = issuerCompany(w, b);
  if (!b.convertPrice || !c || c.status === 'bankrupt') return straight;
  const fx = toSEK(1, c.currency, w.macro);
  const n = b.faceSEK / (b.convertPrice * fx);
  const call = blackScholes({ S: c.price, K: b.convertPrice, t: yearsLeft(w, b), r: w.macro.perCountry[c.country].policyRate, q: c.price > 0 ? c.dividendPerShare / c.price : 0, sigma: historicalVol(c), call: true }).price;
  return Math.max(straight + n * call * fx, n * c.price * fx);
}

export function yieldCurve(w: World, country: Country): { years: number; y: number }[] {
  return [2, 5, 10].map((years) => ({ years, y: w.macro.perCountry[country].policyRate + termPremium(years) }));
}
export function isHighYield(w: World, b: BondIssue): boolean {
  const c = issuerCompany(w, b);
  return !!c && c.status !== 'bankrupt' && creditSpread(c) > 0.04;
}

/** Ny emission från ett bolag (styrelserummet). Konverteringskurs 25 % över aktuell kurs. */
export function newCompanyBond(w: World, c: CompanyState, amountLocal: number, years: number, convertible: boolean): BondIssue {
  const y = w.macro.perCountry[c.country].policyRate + termPremium(years) + creditSpread(c);
  return {
    id: `${c.id}-b${w.nextId}`, issuer: c.id, currency: c.currency, coupon: Math.max(0.0025, convertible ? y * 0.5 : y),
    issueDay: w.day, maturityDay: w.day + years * TRADING_DAYS_PER_YEAR, faceSEK: 1000,
    outstanding: Math.round(toSEK(amountLocal, c.currency, w.macro) / 1000), ...(convertible ? { convertPrice: c.price * 1.25 } : {}),
  };
}

/**
 * Kuponger (årsdagen av emissionen), förfall (nominellt belopp) och konkurs (återvinning).
 * Förfallna statsobligationer ersätts med en ny emission med samma löptid.
 */
export function settleBonds(w0: World): { world: World } {
  const w = autoConvert(w0);
  const byId = new Map(w.bonds.map((b) => [b.id, b]));
  const done = new Set<string>();
  const accounts = w.accounts.map((acc0) => {
    let acc = acc0;
    for (const p of acc0.derivs ?? []) {
      if (p.kind !== 'bond') continue;
      const b = byId.get(p.key.slice(4));
      if (!b) continue;
      const c = issuerCompany(w, b);
      if (c?.status === 'bankrupt') {
        const cash = p.qty * b.faceSEK * RECOVERY;
        acc = { ...acc, derivs: acc.derivs.filter((x) => x.key !== p.key), cashSEK: acc.cashSEK + cash, realizedGainsYTD: acc.realizedGainsYTD + cash - p.qty * p.avgCost };
        done.add(b.id);
        continue;
      }
      const age = w.day - b.issueDay;
      if (age > 0 && age % TRADING_DAYS_PER_YEAR === 0 && w.day <= b.maturityDay) {
        const coupon = p.qty * b.faceSEK * b.coupon;
        acc = { ...acc, cashSEK: acc.cashSEK + coupon, dividendsYTD: acc.dividendsYTD + coupon };
      }
      if (w.day >= b.maturityDay) {
        const cash = p.qty * b.faceSEK;
        acc = { ...acc, derivs: acc.derivs.filter((x) => x.key !== p.key), cashSEK: acc.cashSEK + cash, realizedGainsYTD: acc.realizedGainsYTD + cash - p.qty * p.avgCost };
      }
    }
    return acc;
  });
  const bonds: BondIssue[] = [];
  let companies = w.companies;
  for (const b of w.bonds) {
    const c = issuerCompany(w, b);
    if (c?.status === 'bankrupt' || done.has(b.id)) continue;
    if (w.day < b.maturityDay) { bonds.push(b); continue; }
    if (c) {
      // Bolaget betalar tillbaka lånet vid förfall.
      const amt = fromSEK(b.outstanding * b.faceSEK, c.currency, w.macro);
      companies = companies.map((x) => (x.id === c.id ? { ...x, debt: Math.max(0, x.debt - amt), cash: x.cash - amt } : x));
    }
    if (b.issuer.startsWith('GOV-') || b.issuer === 'BOST-SE') {
      const years = Math.round((b.maturityDay - b.issueDay) / TRADING_DAYS_PER_YEAR);
      const country = countryOf(w, b);
      bonds.push({ ...b, id: `${b.issuer.toLowerCase()}-${years}-d${w.day}`, coupon: Math.max(0.0025, w.macro.perCountry[country].policyRate + termPremium(years) + (b.issuer === 'BOST-SE' ? coveredSpread(w.macro) : 0)), issueDay: w.day, maturityDay: w.day + years * TRADING_DAYS_PER_YEAR });
    }
  }
  return { world: { ...w, accounts, bonds, companies } };
}

/** Byter konvertibler mot nya aktier. Bolagets skuld minskar och aktierna späds ut. */
export function convertBond(w: World, accountId: string, bondId: string, qty: number): { world: World; error?: string } {
  const fail = (error: string) => ({ world: w, error });
  const acc = w.accounts.find((a) => a.id === accountId);
  const b = w.bonds.find((x) => x.id === bondId);
  if (!acc || !b) return fail('Okänt konto eller obligation.');
  if (!b.convertPrice) return fail('Obligationen är inte konvertibel.');
  const c = issuerCompany(w, b);
  if (!c || c.status !== 'listed') return fail('Bolaget är inte noterat; konvertering är inte möjlig.');
  const key = `BND:${b.id}`;
  const pos = acc.derivs?.find((p) => p.key === key);
  const held = pos?.qty ?? 0;
  if (!Number.isInteger(qty) || qty <= 0) return fail('Ange ett helt antal obligationer.');
  if (qty > held) return fail(`Du äger bara ${held} obligationer i lånet.`);
  const fx = toSEK(1, c.currency, w.macro);
  const exact = (qty * b.faceSEK) / (b.convertPrice * fx);
  const n = Math.floor(exact);
  const pxSEK = c.price * fx;
  const fraction = (exact - n) * pxSEK;
  const cost = qty * pos!.avgCost - fraction;
  const cls = (c.shareClasses.find((s) => s.listed) ?? c.shareClasses[0]).cls;
  // En position per bolag och aktieslag: nya aktier läggs till ett långt innehav eller täcker en blankning.
  const old = acc.positions.find((p) => p.companyId === c.id && p.cls === cls);
  const have = old?.qty ?? 0, newQty = have + n, per = n > 0 ? cost / n : 0;
  let avg = old?.avgCost ?? per, realized = 0;
  if (have >= 0) avg = newQty > 0 ? (have * (old?.avgCost ?? 0) + cost) / newQty : avg;
  else {
    realized = (old!.avgCost - per) * Math.min(-have, n);
    if (n > -have) avg = per;
  }
  const rest = acc.positions.filter((p) => p !== old);
  const positions = n === 0 ? acc.positions : newQty === 0 ? rest : [...rest, { companyId: c.id, cls, qty: newQty, avgCost: avg, ...(old?.naring ? { naring: true } : {}) }];
  const derivs = acc.derivs.flatMap((p) => (p.key !== key ? [p] : p.qty - qty > 0 ? [{ ...p, qty: p.qty - qty }] : []));
  const debtLocal = fromSEK(qty * b.faceSEK, c.currency, w.macro);
  return {
    world: {
      ...w,
      accounts: w.accounts.map((a) => (a.id === acc.id ? { ...acc, positions, derivs, cashSEK: acc.cashSEK + fraction, realizedGainsYTD: acc.realizedGainsYTD + realized } : a)),
      bonds: w.bonds.map((x) => (x.id === b.id ? { ...x, outstanding: x.outstanding - qty } : x)),
      companies: w.companies.map((x) => (x.id === c.id
        ? { ...x, debt: Math.max(0, x.debt - debtLocal), equity: x.equity + debtLocal, shareClasses: x.shareClasses.map((s) => (s.cls === cls ? { ...s, shares: s.shares + n } : s)) }
        : x)),
    },
  };
}

/** Vid förfall konverteras konvertibler automatiskt när aktierna är värda mer än det nominella beloppet. */
export function autoConvert(w0: World): World {
  let w = w0;
  for (const b of w0.bonds) {
    if (!b.convertPrice || w0.day < b.maturityDay) continue;
    const c = issuerCompany(w0, b);
    if (!c || c.status !== 'listed') continue;
    const fx = toSEK(1, c.currency, w0.macro);
    if ((b.faceSEK / (b.convertPrice * fx)) * c.price * fx <= b.faceSEK) continue;
    for (const a of w0.accounts) {
      const p = a.derivs?.find((x) => x.key === `BND:${b.id}`);
      if (p && p.qty > 0) w = convertBond(w, a.id, b.id, p.qty).world;
    }
  }
  return w;
}
