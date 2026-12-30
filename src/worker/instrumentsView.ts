/** Instrumentdata till gränssnittet: optionskedja, terminer, obligationer, fonder och egna positioner. */
import type { Account, Country, World } from '../engine/types';
import type { BankAllocation } from '../engine/instruments/types';
import { HUMAN_ID } from '../engine/humans';
import { expiries, strikes, optionKey, optionQuote, optionUnderlyings, parseOptionKey, underlyingData, indexLevel } from '../engine/instruments/options';
import { FUTURE_UNDERLYINGS, futureExpiries, futureKey, futurePriceSEK, parseFutureKey, underlyingInfo } from '../engine/instruments/futures';
import { bondPriceSEK, bondYield, isHighYield, yieldCurve } from '../engine/instruments/bonds';
import { navPerUnitSEK } from '../engine/instruments/funds';
import { quoteFor, OPTION_CONTRACT } from '../engine/instruments/trading';
import { coreTier1, riskWeighted, CT1_MIN, DEFAULT_INSURANCE, solvencyRatio } from '../engine/instruments/banks';
import { toSEK } from '../engine/money';
import { parseSwapKey, maturityDay } from '../engine/instruments/swaps';
import { gameDate, gameDateObj } from '../media/calendar';

export interface Greeks { key: string; priceSEK: number; delta: number; gamma: number; theta: number; vega: number }
export interface OptionChain {
  underlying: string; name: string; spot: number; currency: string; spotSEK: number;
  expiries: { day: number; label: string }[];
  strikes: number[];
  rows: { expiry: number; strike: number; call: Greeks; put: Greeks }[];
}
export interface DerivRow { accountId: string; accountLabel: string; key: string; kind: string; label: string; qty: number; avgCost: number; valueSEK: number; pnlSEK: number }
export interface FutureRow { key: string; underlying: string; name: string; enhet: string; expiryDay: number; expiryLabel: string; priceSEK: number; multiplier: number; marginPct: number; contractSEK: number }
export interface BondRow { id: string; key: string; issuer: string; issuerName: string; country: Country | null; type: 'stat' | 'bostad' | 'foretag'; yearsLeft: number; coupon: number; yieldPct: number; priceSEK: number; highYield: boolean; convertible: boolean }
export interface FundRow { id: string; key: string; name: string; kind: string; navSEK: number; fee: number; mine: boolean; changeYTD: number }
export interface MyFund { id: string; name: string; navSEK: number; units: number; cashSEK: number; valueSEK: number; holdings: { companyId: string; name: string; cls: string; qty: number; valueSEK: number; stake: number }[] }
export interface InstrumentsView {
  underlyings: { id: string; name: string }[];
  chain: OptionChain | null;
  futures: FutureRow[];
  bonds: BondRow[];
  yieldCurves: Record<Country, { years: number; y: number }[]>;
  funds: FundRow[];
  myFund: MyFund | null;
  myDerivs: DerivRow[];
}
export interface BankView { isInsurer: boolean; insurance: import('../engine/instruments/types').InsuranceSettings; solvency: number; depositSpread: number; licenseDay?: number; book: { cash: number; deposits: number } & BankAllocation; allocation: BankAllocation; lendingMargin: number; ct1: number; ct1Min: number; rwa: number; borrowers: { ownerId: string; name: string; loanSEK: number; refused: boolean; deadline?: number }[] }

const NAMES: Record<Country, string> = { SE: 'Sverige', FI: 'Finland', DK: 'Danmark', NO: 'Norge', IS: 'Island' };
const kr = (v: number) => Math.round(v).toLocaleString('sv-SE');
const shortDate = (day: number) => gameDate(day).split(' ').slice(1, 3).join(' ');

export function instrumentLabel(w: World, key: string): string {
  const o = parseOptionKey(key);
  if (o) {
    const name = o.underlying === 'IDX' ? 'NORDENINDEX' : w.companies.find((c) => c.id === o.underlying)?.ticker ?? o.underlying;
    return `${name} ${o.call ? 'köp' : 'sälj'} ${o.strike.toLocaleString('sv-SE')} · ${shortDate(o.expiryDay)}`;
  }
  const f = parseFutureKey(key);
  if (f) return `${underlyingInfo(f.underlying)?.namn ?? f.underlying}-termin · ${shortDate(f.expiryDay)}`;
  if (key.startsWith('BND:')) { const b = w.bonds.find((x) => x.id === key.slice(4)); return b ? `${issuerName(w, b.issuer)} ${(b.coupon * 100).toFixed(2).replace('.', ',')} % ${gameDateObj(b.maturityDay).getUTCFullYear()}` : key; }
  if (key.startsWith('FND:')) return w.funds.find((x) => x.id === key.slice(4))?.name ?? key;
  const s = parseSwapKey(key);
  if (s) return `Swap ${s.country} ${s.years} år, fast ${(s.fixed * 100).toFixed(2).replace('.', ',')} % · till ${shortDate(maturityDay(s))}`;
  return key;
}
function issuerName(w: World, issuer: string): string {
  if (issuer.startsWith('GOV-')) return `Statsobligation ${NAMES[issuer.slice(4) as Country]}`;
  if (issuer === 'BOST-SE') return 'Bostadsobligation';
  return w.companies.find((c) => c.id === issuer)?.name ?? issuer;
}

function greeks(w: World, key: string): Greeks {
  const q = optionQuote(w, key);
  return { key, priceSEK: q?.price ?? 0, delta: q?.delta ?? 0, gamma: q?.gamma ?? 0, theta: q?.theta ?? 0, vega: q?.vega ?? 0 };
}

export function buildChain(w: World, underlying: string): OptionChain | null {
  const u = underlyingData(w, underlying);
  if (!u || !(u.S > 0)) return null;
  const c = underlying === 'IDX' ? undefined : w.companies.find((x) => x.id === underlying);
  const ex = expiries(w.day), ks = strikes(u.S);
  const rows = ex.flatMap((e) => ks.map((k) => ({ expiry: e, strike: k, call: greeks(w, optionKey(underlying, true, k, e)), put: greeks(w, optionKey(underlying, false, k, e)) })));
  return { underlying, name: c?.name ?? 'NORDENINDEX', spot: u.S, currency: c?.currency ?? 'punkter', spotSEK: u.S * u.fx, expiries: ex.map((d) => ({ day: d, label: shortDate(d) })), strikes: ks, rows };
}

export function buildInstrumentsView(w: World, chainFor: string | null, viewer = HUMAN_ID): InstrumentsView {
  const und = optionUnderlyings(w);
  const futures: FutureRow[] = FUTURE_UNDERLYINGS.flatMap((u) => futureExpiries(w.day).map((e) => {
    const key = futureKey(u.id, e), px = futurePriceSEK(w, key);
    return { key, underlying: u.id, name: u.namn, enhet: u.enhet, expiryDay: e, expiryLabel: shortDate(e), priceSEK: px, multiplier: u.multiplier, marginPct: u.marginal, contractSEK: px * u.multiplier };
  }));
  const bonds: BondRow[] = w.bonds.filter((b) => b.maturityDay > w.day).map((b) => {
    const gov = b.issuer.startsWith('GOV-');
    return {
      id: b.id, key: `BND:${b.id}`, issuer: b.issuer, issuerName: issuerName(w, b.issuer), country: gov ? (b.issuer.slice(4) as Country) : b.issuer === 'BOST-SE' ? 'SE' : w.companies.find((c) => c.id === b.issuer)?.country ?? null,
      type: gov ? 'stat' : b.issuer === 'BOST-SE' ? 'bostad' : 'foretag', yearsLeft: (b.maturityDay - w.day) / 252, coupon: b.coupon, yieldPct: bondYield(w, b), priceSEK: bondPriceSEK(w, b), highYield: isHighYield(w, b), convertible: !!b.convertPrice,
    };
  });
  const funds: FundRow[] = w.funds.filter((f) => !f.closed).map((f) => {
    const nav = navPerUnitSEK(w, f);
    return { id: f.id, key: `FND:${f.id}`, name: f.name, kind: f.kind, navSEK: nav, fee: f.fee, mine: f.managerId === viewer, changeYTD: nav / (f.yearStartNavSEK || 100) - 1 };
  });
  const own = w.funds.find((f) => f.kind === 'egen' && f.managerId === viewer);
  let myFund: MyFund | null = null;
  if (own) {
    const holdings = own.holdings.map((h) => {
      const c = w.companies.find((x) => x.id === h.companyId)!;
      const shares = c.shareClasses.reduce((s, x) => s + x.shares, 0);
      return { companyId: h.companyId, name: c.name, cls: h.cls, qty: h.qty, valueSEK: c.status === 'bankrupt' ? 0 : toSEK(h.qty * c.price, c.currency, w.macro), stake: h.qty / shares };
    });
    const nav = navPerUnitSEK(w, own);
    myFund = { id: own.id, name: own.name, navSEK: nav, units: own.units, cashSEK: own.cashSEK, valueSEK: nav * own.units, holdings };
  }
  const myDerivs: DerivRow[] = [];
  for (const a of w.accounts.filter((x) => x.ownerId === viewer)) {
    for (const p of a.derivs ?? []) {
      const q = quoteFor(w, p.key);
      const value = p.kind === 'future' ? 0 : p.qty * (q?.mid ?? 0);
      const pnl = p.kind === 'future' ? p.qty * ((q?.mid ?? p.avgCost) - p.avgCost) : value - p.qty * p.avgCost;
      myDerivs.push({ accountId: a.id, accountLabel: a.type === 'AF' ? 'AF' : a.type, key: p.key, kind: p.kind, label: instrumentLabel(w, p.key), qty: p.qty, avgCost: p.avgCost, valueSEK: value, pnlSEK: pnl });
    }
  }
  return {
    underlyings: und.map((id) => ({ id, name: id === 'IDX' ? 'NORDENINDEX' : w.companies.find((c) => c.id === id)?.name ?? id })).sort((a, b) => (a.id === 'IDX' ? -1 : b.id === 'IDX' ? 1 : a.name.localeCompare(b.name, 'sv'))),
    chain: chainFor ? buildChain(w, chainFor) : null,
    futures, bonds,
    yieldCurves: Object.fromEntries((['SE', 'FI', 'DK', 'NO', 'IS'] as Country[]).map((c) => [c, yieldCurve(w, c)])) as InstrumentsView['yieldCurves'],
    funds, myFund, myDerivs,
  };
}

export function bankView(w: World, companyId: string, viewer = HUMAN_ID): BankView | undefined {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c?.bank) return undefined;
  const b = c.bank;
  const borrowers = w.accounts.filter((a: Account) => a.lenderId === c.id && a.ownerId !== viewer && !a.ownerId.startsWith('company:'))
    .map((a) => ({ ownerId: a.ownerId, name: w.players.find((p) => p.id === a.ownerId)?.name ?? a.ownerId, loanSEK: a.loanSEK, refused: !!a.loanRefused, deadline: a.loanCallDeadline }));
  return { isInsurer: c.sector === 'forsakring', insurance: b.insurance ?? DEFAULT_INSURANCE, solvency: solvencyRatio(c), depositSpread: b.depositSpread ?? 0, ...(c.licenseDay !== undefined && w.day < c.licenseDay ? { licenseDay: c.licenseDay } : {}), book: { cash: b.cash, deposits: b.deposits, govBonds: b.govBonds, mortgages: b.mortgages, consumer: b.consumer, corporate: b.corporate, highYield: b.highYield }, allocation: b.allocation, lendingMargin: b.lendingMargin, ct1: coreTier1(b, c.equity), ct1Min: CT1_MIN, rwa: riskWeighted(b), borrowers };
}
export { indexLevel, OPTION_CONTRACT, kr };
