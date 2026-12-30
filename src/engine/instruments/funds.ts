import { taxCorpGain } from '../holdingInvest';
/** Fonder: indexfonder, sektorfonder, räntefond, hävstångs-ETF och spelarens egen fond. */
import { cleanTitle } from '../humans';
import type { MacroState, World } from '../types';
import { DAYS_PER_QUARTER, TRADING_DAYS_PER_YEAR } from '../types';
import type { Fund } from './types';
import { indexLevel } from './options';
import { termPremium } from './init';
import { totalShares } from '../company';
import { toSEK } from '../money';

/** En fond får äga högst 10 % av ett bolag (förenklad UCITS-regel). */
export const MAX_FUND_STAKE = 0.1;
export const PERF_FEE = 0.2;
const LEVERAGED_FLOOR = 0.01;

const byIdCache = new WeakMap<World['companies'], Map<string, World['companies'][number]>>();
function companyMap(w: World) {
  let m = byIdCache.get(w.companies);
  if (!m) { m = new Map(w.companies.map((c) => [c.id, c])); byIdCache.set(w.companies, m); }
  return m;
}
function holdingsValueSEK(w: World, f: Fund): number {
  let v = 0;
  const map = companyMap(w);
  for (const h of f.holdings) {
    const c = map.get(h.companyId);
    if (c && c.status !== 'bankrupt') v += toSEK(h.qty * c.price, c.currency, w.macro);
  }
  return v;
}
const isSynthetic = (f: Fund) => f.kind === 'ranta' || f.kind === 'bull3' || f.kind === 'bear3';

/** NAV per andel i SEK. */
export function navPerUnitSEK(w: World, f: Fund): number {
  if (isSynthetic(f)) return f.navSEK;
  return Math.max(0, (f.cashSEK + holdingsValueSEK(w, f)) / (f.units || 1));
}

/** Löser in alla andelar i en fond till NAV (stängd hävstångsfond). */
function redeemAll(w: World, f: Fund, nav: number): World {
  const key = `FND:${f.id}`;
  return {
    ...w,
    accounts: w.accounts.map((a) => {
      const p = a.derivs?.find((x) => x.key === key);
      if (!p) return a;
      const cash = p.qty * nav;
      const gain = cash - p.qty * p.avgCost;
      // I ett bolag är vinsten skattepliktig.
      return taxCorpGain({ ...a, derivs: a.derivs.filter((x) => x.key !== key), cashSEK: a.cashSEK + cash, realizedGainsYTD: a.realizedGainsYTD + gain }, gain);
    }),
  };
}

/** Ett börsdagssteg för alla fonder. Anropas efter att indexhistoriken uppdaterats. */
export function stepFunds(w0: World, prevMacro: MacroState): World {
  let w = w0;
  const h = w.indexHistory;
  const idxRet = h.length >= 2 && h[h.length - 2] > 0 ? h[h.length - 1] / h[h.length - 2] - 1 : 0;
  const dRate = w.macro.perCountry.SE.policyRate - prevMacro.perCountry.SE.policyRate;
  const quarter = w.day > 0 && w.day % DAYS_PER_QUARTER === 0;
  const yearEnd = w.day > 0 && w.day % TRADING_DAYS_PER_YEAR === 0;
  const lvl = indexLevel(w);
  const funds: Fund[] = [];
  for (const f0 of w.funds) {
    let f = { ...f0 };
    const dayFee = f.fee / TRADING_DAYS_PER_YEAR;
    if (f.kind === 'bull3' || f.kind === 'bear3') {
      const nav = f.navSEK * Math.max(0, 1 + (f.kind === 'bull3' ? 3 : -3) * idxRet - dayFee);
      if (nav < f.startNavSEK * LEVERAGED_FLOOR) {
        // Fonden stängs: andelsägarna får NAV och fonden startas om på 100.
        w = redeemAll(w, f, Math.max(0, nav));
        f = { ...f, navSEK: 100, startNavSEK: 100, yearStartNavSEK: 100 };
      } else f.navSEK = nav;
    } else if (f.kind === 'ranta') {
      const y = w.macro.perCountry.SE.policyRate + termPremium(5);
      f.navSEK = f.navSEK * (1 + (y - f.fee) / TRADING_DAYS_PER_YEAR - 5 * dRate);
    } else {
      const value = f.cashSEK + holdingsValueSEK(w, f);
      f.cashSEK -= value * dayFee;
      f.navSEK = navPerUnitSEK(w, f);
    }
    if (f.kind === 'egen') {
      const ret = f.navSEK / (f.yearStartNavSEK || 100) - 1;
      const iret = lvl / (f.yearStartIndex || 1000) - 1;
      if (quarter) {
        const value = f.navSEK * f.units;
        const rate = Math.min(0.3, Math.max(-0.15, 0.02 + 1.5 * (ret - iret))) / 4;
        const flow = Math.max(-f.cashSEK, value * rate);
        f = { ...f, cashSEK: f.cashSEK + flow, units: f.units + flow / (f.navSEK || 1) };
      }
      if (yearEnd) {
        const fee = PERF_FEE * Math.max(0, ret - iret) * f.navSEK * f.units;
        if (fee > 0 && f.managerId) {
          f = { ...f, cashSEK: f.cashSEK - fee };
          const mgr = `${f.managerId}-af`;
          w = { ...w, accounts: w.accounts.map((a) => (a.id === mgr ? { ...a, cashSEK: a.cashSEK + fee, realizedGainsYTD: a.realizedGainsYTD + fee } : a)) };
        }
        f.navSEK = navPerUnitSEK(w, f);
      }
    }
    if (yearEnd) f = { ...f, yearStartNavSEK: f.navSEK, yearStartIndex: lvl };
    funds.push(f);
  }
  return { ...w, funds };
}

/** Starta en egen fond med startkapital från AF-kontot; förvaltaren äger startandelarna. */
export function startFund(w: World, owner: string, name: string, seedSEK: number): { world: World; error?: string } {
  const fail = (error: string) => ({ world: w, error });
  if (w.funds.some((f) => f.kind === 'egen' && f.managerId === owner)) return fail('Du förvaltar redan en fond.');
  const acc = w.accounts.find((a) => a.id === `${owner}-af`);
  if (!acc) return fail('Okänt konto.');
  if (!(seedSEK >= 1e6)) return fail('Startkapitalet ska vara minst 1 miljon kronor.');
  if (seedSEK > acc.cashSEK) return fail('Otillräcklig kassa på AF-kontot.');
  const id = `fnd-egen-${w.nextId}`;
  const units = seedSEK / 100;
  const f: Fund = { id, name: cleanTitle(name, 'Min fond'), kind: 'egen', fee: 0.015, navSEK: 100, units, managerId: owner, holdings: [], cashSEK: seedSEK, perfFee: PERF_FEE, startNavSEK: 100, yearStartNavSEK: 100, yearStartIndex: indexLevel(w) };
  const next = { ...acc, cashSEK: acc.cashSEK - seedSEK, derivs: [...(acc.derivs ?? []), { key: `FND:${id}`, kind: 'fund' as const, qty: units, avgCost: 100 }] };
  return { world: { ...w, nextId: w.nextId + 1, funds: [...w.funds, f], accounts: w.accounts.map((a) => (a.id === acc.id ? next : a)) } };
}

/** Förvaltaren handlar aktier i den egna fonden. */
export function fundTrade(w: World, owner: string, fundId: string, companyId: string, cls: string, qty: number): { world: World; error?: string } {
  const fail = (error: string) => ({ world: w, error });
  const f = w.funds.find((x) => x.id === fundId);
  if (!f || f.kind !== 'egen' || f.managerId !== owner) return fail('Du förvaltar inte den fonden.');
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || c.status !== 'listed') return fail('Bolaget är inte noterat.');
  if (!c.shareClasses.some((s) => s.cls === cls && s.listed)) return fail(`Aktieslaget ${cls} handlas inte.`);
  if (!Number.isInteger(qty) || qty === 0) return fail('Ange ett helt antal aktier.');
  const held = f.holdings.find((x) => x.companyId === companyId && x.cls === cls)?.qty ?? 0;
  if (held + qty < 0) return fail('Fonden kan inte blanka.');
  const stake = (f.holdings.filter((x) => x.companyId === companyId).reduce((s, x) => s + x.qty, 0) + qty) / totalShares(c);
  if (qty > 0 && stake > MAX_FUND_STAKE) return fail('En fond får äga högst 10 % av ett bolag.');
  const px = toSEK(c.price, c.currency, w.macro) * (1 + Math.sign(qty) * 0.001);
  if (qty > 0 && qty * px > f.cashSEK) return fail('Fonden har inte tillräckligt med kassa.');
  const holdings = f.holdings.filter((x) => !(x.companyId === companyId && x.cls === cls));
  if (held + qty > 0) holdings.push({ companyId, cls, qty: held + qty });
  return { world: { ...w, funds: w.funds.map((x) => (x.id === fundId ? { ...x, holdings, cashSEK: x.cashSEK - qty * px } : x)) } };
}
