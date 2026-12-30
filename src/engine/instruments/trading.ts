/**
 * Handel, värdering, säkerhet och avräkning för instrument (optioner, terminer, obligationer, fonder).
 * Positioner lagras i kontrakt; avgCost är SEK per kontrakt.
 */
import type { Account, CompanyState, World } from '../types';
import type { DerivPosition, InstrumentKind } from './types';
import { marginStatus, forceLiquidate } from '../accounts';
import { toSEK } from '../money';
import { expiries, optionQuote, optionUnderlyings, parseOptionKey, strikes, underlyingData } from './options';
import { bondPriceSEK } from './bonds';
import { futureExpiries, futurePriceSEK, parseFutureKey, underlyingInfo } from './futures';
import { navPerUnitSEK } from './funds';
import { CRYPTO, PHYSICAL, cryptoSEK, physicalSEK } from './crypto';
import { parseSwapKey, swapValueSEK, maturityDay, currentSwapKey, SWAP_MARGIN, SWAP_NOTIONAL, SWAP_YEARS } from './swaps';

export const OPTION_CONTRACT = 100;
/** Säkerhet för utfärdad option: andel av underliggande värde utöver optionens marknadsvärde. */
export const WRITE_MARGIN = 0.2;

export interface Quote {
  kind: InstrumentKind;
  /** Mittpris i SEK per kontrakt. */
  mid: number;
  /** Relativ spread (köp betalar mid·(1+s/2)). */
  spread: number;
  /** Minsta spread i SEK per kontrakt. */
  minSpread: number;
  /** Krav på säkerhet för en kort position, SEK per kontrakt (utöver eventuell likvid). */
  shortMargin: number;
  /** Krav på säkerhet för en lång position (terminer), SEK per kontrakt. */
  longMargin: number;
  /** Kan inte längre handlas (förfallen/inlöst). */
  expired: boolean;
}
export type Pricer = (w: World, key: string) => Quote | null;

function optionPricer(w: World, key: string): Quote | null {
  const o = parseOptionKey(key);
  if (!o) return null;
  const q = optionQuote(w, key);
  if (!q) return { kind: 'option', mid: 0, spread: 0, minSpread: 0, shortMargin: 0, longMargin: 0, expired: true };
  const mid = q.price * OPTION_CONTRACT;
  return { kind: 'option', mid, spread: 0.03, minSpread: 0.05 * OPTION_CONTRACT, shortMargin: mid + WRITE_MARGIN * q.spotSEK * OPTION_CONTRACT, longMargin: 0, expired: false };
}

function bondPricer(w: World, key: string): Quote | null {
  const b = w.bonds.find((x) => x.id === key.slice(4));
  if (!b) return null;
  const gov = b.issuer.startsWith('GOV-') || b.issuer === 'BOST-SE';
  return { kind: 'bond', mid: bondPriceSEK(w, b), spread: gov ? 0.002 : 0.01, minSpread: 0, shortMargin: 0, longMargin: 0, expired: w.day >= b.maturityDay };
}

function futurePricer(w: World, key: string): Quote | null {
  const f = parseFutureKey(key);
  if (!f) return null;
  const u = underlyingInfo(f.underlying)!;
  const mid = futurePriceSEK(w, key) * u.multiplier;
  return { kind: 'future', mid, spread: 0.0005, minSpread: 0, shortMargin: mid * u.marginal, longMargin: mid * u.marginal, expired: w.day >= f.expiryDay };
}

/** Prissättare per nyckelprefix; nya instrument registreras här. */
function fundPricer(w: World, key: string): Quote | null {
  const f = w.funds.find((x) => x.id === key.slice(4));
  if (!f) return null;
  return { kind: 'fund', mid: navPerUnitSEK(w, f), spread: f.kind === 'bull3' || f.kind === 'bear3' ? 0.005 : 0.002, minSpread: 0, shortMargin: 0, longMargin: 0, expired: !!f.closed };
}
function cryptoPricer(w: World, key: string): Quote | null {
  const id = key.slice(4);
  if (!(id in CRYPTO)) return null;
  return { kind: 'crypto', mid: cryptoSEK(w.macro, id), spread: 0.005, minSpread: 0, shortMargin: 0, longMargin: 0, expired: false };
}
function physicalPricer(w: World, key: string): Quote | null {
  const id = key.slice(4);
  if (!(id in PHYSICAL)) return null;
  return { kind: 'physical', mid: physicalSEK(w.macro, id), spread: 0.01, minSpread: 0, shortMargin: 0, longMargin: 0, expired: false };
}
function swapPricer(w: World, key: string): Quote | null {
  const s = parseSwapKey(key);
  if (!s) return null;
  const mid = swapValueSEK(w, key);
  const base = SWAP_MARGIN * SWAP_NOTIONAL;
  // Säkerheten täcker även ett negativt marknadsvärde för den sida som förlorar.
  return { kind: 'swap', mid, spread: 0, minSpread: 0, shortMargin: base + Math.max(0, mid), longMargin: base + Math.max(0, -mid), expired: w.day >= maturityDay(s) };
}
export const PRICERS: Record<string, Pricer> = { OPT: optionPricer, BND: bondPricer, FUT: futurePricer, FND: fundPricer, CRY: cryptoPricer, PHY: physicalPricer, SWP: swapPricer };
export const quoteFor = (w: World, key: string): Quote | null => PRICERS[key.split(':')[0]]?.(w, key) ?? null;
const kindOf = (key: string): InstrumentKind | null => ({ OPT: 'option', FUT: 'future', BND: 'bond', FND: 'fund', CRY: 'crypto', PHY: 'physical', SWP: 'swap' } as const)[key.split(':')[0] as 'OPT'] ?? null;

/** Marknadsvärde av instrumentpositioner i SEK (korta positioner negativa). Terminer värderas via daglig avräkning (0). */
export function derivMarketValueSEK(w: World, acc: Account): number {
  let v = 0;
  for (const p of acc.derivs ?? []) {
    if (p.kind === 'future') continue;
    const q = quoteFor(w, p.key);
    if (q && !q.expired) v += p.qty * q.mid;
  }
  return v;
}
/** Säkerhetskrav (SEK) för korta optioner och alla terminer. */
export function derivMarginSEK(w: World, acc: Account): number {
  let m = 0;
  for (const p of acc.derivs ?? []) {
    const q = quoteFor(w, p.key);
    if (!q || q.expired) continue;
    if (p.qty < 0) m += -p.qty * q.shortMargin;
    else m += p.qty * q.longMargin;
  }
  return m;
}
/** Kontots nettovärde inklusive instrument. */
export function accountValueSEK(w: World, acc: Account, base: (a: Account) => number): number {
  return base(acc) + derivMarketValueSEK(w, acc);
}
/** Belåningsstatus inklusive instrument: långa instrument har inget belåningsvärde, korta kräver säkerhet. */
/** Uppsagt lån: efter fristen finns inget belåningsutrymme kvar. */
const loanCap = (w: World, acc: Account) => (acc.loanCallDeadline !== undefined && w.day >= acc.loanCallDeadline && acc.loanSEK > 0 ? 0 : Infinity);
export function accountMargin(w: World, acc: Account) {
  // Korta optioners likvid ligger i kassan; kravet (marknadsvärde + 20 %) läggs som skuld. Långa optioner minskar inte skulden.
  // Pengar från ett förvärvslån som ännu inte använts ger inget belåningsutrymme.
  const lboCash = Math.min(Math.max(0, acc.cashSEK), acc.acquisitionLoanSEK ?? 0);
  return marginStatus(acc, w.companies, w.macro, derivMarginSEK(w, acc) + lboCash, loanCap(w, acc));
}

function applyFill(acc: Account, key: string, kind: InstrumentKind, qty: number, pricePerContract: number): Account {
  const derivs = (acc.derivs ?? []).map((p) => ({ ...p }));
  const pos = derivs.find((p) => p.key === key);
  const held = pos?.qty ?? 0;
  const newQty = held + qty;
  let realized = 0;
  let avgCost = pos?.avgCost ?? pricePerContract;
  if (held === 0 || Math.sign(held) === Math.sign(qty)) avgCost = held === 0 ? pricePerContract : (avgCost * Math.abs(held) + pricePerContract * Math.abs(qty)) / Math.abs(newQty);
  else {
    const closing = Math.min(Math.abs(held), Math.abs(qty));
    realized = (pricePerContract - avgCost) * closing * Math.sign(held);
    if (Math.abs(qty) > Math.abs(held)) avgCost = pricePerContract;
  }
  const rest = derivs.filter((p) => p.key !== key);
  if (newQty !== 0) rest.push({ key, kind, qty: newQty, avgCost });
  // Terminer och swappar kostar inget att ingå; bara realiserat resultat går till kassan.
  const cashDelta = kind === 'future' || kind === 'swap' ? realized : -qty * pricePerContract;
  return { ...acc, derivs: rest, cashSEK: acc.cashSEK + cashDelta, realizedGainsYTD: acc.realizedGainsYTD + realized };
}

function seriesExists(w: World, key: string): boolean {
  const f = parseFutureKey(key);
  if (f) return futureExpiries(w.day).includes(f.expiryDay);
  const s = parseSwapKey(key);
  if (s) return SWAP_YEARS.includes(s.years as 2) && ['SE', 'FI', 'DK', 'NO', 'IS'].includes(s.country) && currentSwapKey(w, s.country, s.years) === key;
  const o = parseOptionKey(key);
  if (!o) return true;
  if (!optionUnderlyings(w).includes(o.underlying)) return false;
  if (!expiries(w.day).includes(o.expiryDay)) return false;
  const u = underlyingData(w, o.underlying);
  return !!u && strikes(u.S).includes(o.strike);
}

/** Köp (qty > 0) eller sälj/utfärda (qty < 0) kontrakt. */
export function tradeDeriv(w: World, accountId: string, key: string, qty: number): { world: World; error?: string } {
  const fail = (error: string) => ({ world: w, error });
  const acc = w.accounts.find((a) => a.id === accountId);
  if (!acc) return fail('Okänt konto.');
  if (!Number.isInteger(qty) || qty === 0) return fail('Ange ett helt antal kontrakt.');
  const kind = kindOf(key);
  if (kind === 'physical') {
    const co = acc.type === 'BOLAG' ? w.companies.find((c) => `company:${c.id}` === acc.ownerId) : undefined;
    if (!(acc.type === 'HOLDING' || (co && co.sector !== 'bank' && co.sector !== 'forsakring'))) return fail('Fysiska råvaror kan bara ägas av bolag (inte banker) och holdingbolag.');
  } else if (acc.type !== 'AF' && acc.type !== 'ISK' && acc.type !== 'HOLDING') return fail('Instrument kan bara handlas på AF- eller ISK-konto och i holdingbolaget.');
  if (kind === 'crypto' && acc.type !== 'AF' && acc.type !== 'HOLDING') return fail('Krypto kan bara handlas på AF-konto och i holdingbolaget.');
  const q = quoteFor(w, key);
  if (!kind || !q || q.expired) return fail('Serien finns inte.');
  if (acc.derivs?.some((p) => p.key === key && p.locked)) return fail('Personaloptioner kan inte säljas.');
  const held = acc.derivs?.find((p) => p.key === key)?.qty ?? 0;
  const opensOrGrows = held === 0 || Math.sign(held) === Math.sign(qty) || Math.abs(qty) > Math.abs(held);
  if (opensOrGrows && !seriesExists(w, key)) return fail('Serien finns inte.');
  if (kind === 'future' && acc.type !== 'AF' && acc.type !== 'HOLDING') return fail('Terminer kan bara handlas på AF-konto och i holdingbolaget.');
  if (kind === 'swap' && acc.type !== 'AF') return fail('Swappar kan bara handlas på AF-konto.');
  const newQty = held + qty;
  if (newQty < 0 && (kind === 'bond' || kind === 'fund')) return fail('Obligationer och fonder kan inte blankas.');
  if (newQty < 0 && kind === 'crypto') return fail('Krypto kan inte blankas.');
  if (newQty < 0 && kind === 'physical') return fail('Fysiska råvaror kan inte blankas.');
  if (newQty < 0 && newQty < held && acc.type !== 'AF') return fail(kind === 'option' ? 'Optioner kan bara utfärdas på AF-konto.' : 'Korta positioner kräver AF-konto.');
  const half = Math.max(q.mid * q.spread, q.minSpread) / 2;
  // Swappens värde kan vara negativt.
  const px = kind === 'swap' ? q.mid : Math.max(0, q.mid + Math.sign(qty) * half);
  const filled = applyFill(acc, key, kind, qty, px);
  // I ett aktiebolag beskattas vinst på instrument med bolagsskatt.
  const next = acc.type === 'HOLDING' ? { ...filled, taxableYTD: filled.taxableYTD + (filled.realizedGainsYTD - acc.realizedGainsYTD) } : filled;
  if (qty > 0 && next.cashSEK < 0 && acc.type !== 'AF') return fail(`Otillräcklig täckning: ordern kostar ${Math.round(qty * px).toLocaleString('sv-SE')} kr.`);
  const riskUp = Math.abs(newQty) > Math.abs(held) || Math.sign(newQty) !== Math.sign(held);
  // Holdingbolaget får inte låna: terminernas säkerhet måste finnas i kassan, inte i aktier.
  if (riskUp && kind === 'future' && acc.type === 'HOLDING' && next.cashSEK < derivMarginSEK(w, next)) return fail('Holdingbolaget får inte låna, så säkerheten för terminer måste finnas i kassan.');
  if (riskUp && (next.cashSEK < 0 || accountMargin({ ...w, accounts: w.accounts.map((a) => (a.id === acc.id ? next : a)) }, next).call)) return fail('Säkerheten räcker inte.');
  let world: World = { ...w, accounts: w.accounts.map((a) => (a.id === acc.id ? next : a)) };
  // Stora optionsaffärer blir nyheter.
  const o = parseOptionKey(key);
  if (o) {
    const u = underlyingData(w, o.underlying);
    const notional = Math.abs(qty) * OPTION_CONTRACT * (u ? u.S * u.fx : 0);
    if (notional > 2e8) {
      const name = o.underlying === 'IDX' ? 'NORDENINDEX' : w.companies.find((c) => c.id === o.underlying)?.name ?? o.underlying;
      world = { ...world, news: [...world.news, { day: w.day, title: `Rekordstor optionsaffär i ${name}`, body: `${Math.abs(qty).toLocaleString('sv-SE')} ${o.call ? 'köp' : 'sälj'}optioner med lösen ${o.strike.toLocaleString('sv-SE')} har ${qty > 0 ? 'köpts' : 'sålts'}.`, ...(o.underlying !== 'IDX' ? { companyId: o.underlying } : {}), tone: 'neutral' as const }].slice(-500) };
    }
  }
  return { world };
}

/** Justera aktieposition direkt (lösen av optioner), utan courtage och likviditetstak. */
function moveShares(acc: Account, c: CompanyState, qty: number, pxSEK: number): Account {
  const cls = (c.shareClasses.find((s) => s.listed) ?? c.shareClasses[0]).cls;
  const positions = acc.positions.map((p) => ({ ...p }));
  const pos = positions.find((p) => p.companyId === c.id && p.cls === cls);
  const held = pos?.qty ?? 0, newQty = held + qty;
  let avgCost = pos?.avgCost ?? pxSEK, realized = 0;
  if (held === 0 || Math.sign(held) === Math.sign(qty)) avgCost = held === 0 ? pxSEK : (avgCost * Math.abs(held) + pxSEK * Math.abs(qty)) / Math.abs(newQty);
  else { const closing = Math.min(Math.abs(held), Math.abs(qty)); realized = (pxSEK - avgCost) * closing * Math.sign(held); if (Math.abs(qty) > Math.abs(held)) avgCost = pxSEK; }
  const rest = positions.filter((p) => !(p.companyId === c.id && p.cls === cls));
  if (newQty !== 0) rest.push({ companyId: c.id, cls, qty: newQty, avgCost, ...(pos?.naring ? { naring: true } : {}) });
  return { ...acc, positions: rest, cashSEK: acc.cashSEK - qty * pxSEK, realizedGainsYTD: acc.realizedGainsYTD + realized };
}

/**
 * Avräkna optioner som förfaller idag eller tidigare. Aktieoptioner på noterade bolag löses fysiskt
 * (inre värdet avräknas kontant och aktierna byter ägare till marknadskurs, vilket netto blir lösenpriset);
* indexoptioner, optioner på avnoterade bolag och optioner på ISK avräknas kontant (ISK får varken blanka eller belånas). Returnerar påverkade (ägare, bolag).
 */
export function settleExpiries(w: World): { world: World; touched: { owner: string; companyId: string }[] } {
  const touched: { owner: string; companyId: string }[] = [];
  const accounts = w.accounts.map((acc0) => {
    let acc = acc0;
    for (const p of acc0.derivs ?? []) {
      const o = p.kind === 'option' ? parseOptionKey(p.key) : null;
      if (!o || o.expiryDay > w.day) continue;
      const u = underlyingData(w, o.underlying);
      const S = u?.S ?? 0, fx = u?.fx ?? 1;
      const intrinsic = Math.max(0, o.call ? S - o.strike : o.strike - S);
      const cash = p.qty * OPTION_CONTRACT * intrinsic * fx;
      acc = { ...acc, derivs: acc.derivs.filter((x) => x.key !== p.key), cashSEK: acc.cashSEK + cash, realizedGainsYTD: acc.realizedGainsYTD + cash - p.qty * p.avgCost };
      const c = o.underlying === 'IDX' ? undefined : w.companies.find((x) => x.id === o.underlying);
      if (intrinsic > 0 && c && c.status === 'listed' && acc.type !== 'ISK') {
        // Köpare av call och utfärdare av put tar emot aktier; köpare av put och utfärdare av call levererar.
        const shares = p.qty * OPTION_CONTRACT * (o.call ? 1 : -1);
        acc = moveShares(acc, c, shares, S * fx);
        touched.push({ owner: acc.ownerId, companyId: c.id });
      }
    }
    return acc;
  });
  return { world: { ...w, accounts }, touched };
}

/**
 * Tvångsstängning vid marginalkrav: först korta instrument, sedan långa, sist aktier.
 */
export function forceLiquidateAll(w: World, acc0: Account): Account {
  let acc = acc0;
  const sorted = [...(acc.derivs ?? [])].filter((p) => !p.locked).sort((a, b) => (a.qty < 0 ? -1 : 1) - (b.qty < 0 ? -1 : 1));
  for (const p of sorted) {
    const ww = { ...w, accounts: w.accounts.map((a) => (a.id === acc.id ? acc : a)) };
    if (!accountMargin(ww, acc).call) return acc;
    const q = quoteFor(ww, p.key);
    if (!q || q.expired) continue;
    const half = Math.max(q.mid * q.spread, q.minSpread) / 2;
    acc = applyFill(acc, p.key, p.kind, -p.qty, p.kind === 'swap' ? q.mid : Math.max(0, q.mid - Math.sign(p.qty) * half));
    if (acc.cashSEK < 0) acc = { ...acc, loanSEK: acc.loanSEK - acc.cashSEK, cashSEK: 0 };
  }
  const ww = { ...w, accounts: w.accounts.map((a) => (a.id === acc.id ? acc : a)) };
  return forceLiquidate(acc, w.companies, w.macro, w.filledToday, derivMarginSEK(ww, acc), loanCap(w, acc));
}

export type { DerivPosition };
