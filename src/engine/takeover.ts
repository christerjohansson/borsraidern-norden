import type { Account, CompanyState, Offer, World } from './types';
import { toSEK } from './money';
import { totalShares } from './company';
import { voteShare, capitalShare, holdingsFromAccounts } from './ownership';
import { RULES } from '../data/rules';

const SIX_MONTHS = 126;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Andel av fria aktieägare som accepterar ett bud. */
export function acceptanceRate(premium: number, boardRecommends: boolean, competing: boolean): number {
  let a = 1 / (1 + Math.exp(-(premium - 0.2) * 12));
  if (boardRecommends) a += 0.15;
  if (competing) a -= 0.25;
  return clamp(a, 0, 0.98);
}

const company = (w: World, id: string) => w.companies.find((c) => c.id === id);
const account = (w: World, id: string) => w.accounts.find((a) => a.id === id);
const longQty = (accounts: Account[], companyId: string) =>
  accounts.reduce((s, a) => s + a.positions.filter((p) => p.companyId === companyId && p.qty > 0).reduce((x, p) => x + p.qty, 0), 0);

/** Returnerar felmeddelande på svenska, eller null om budet är giltigt. */
export function validateOffer(o: Offer, w: World): string | null {
  const c = company(w, o.companyId);
  if (!c || c.status !== 'listed') return 'Bolaget är inte noterat.';
  if (!(o.pricePerShare > 0)) return 'Budpriset måste vara positivt.';
  if (o.consideration !== 'kontant') return 'I den här versionen kan bud bara lämnas kontant.';
  const acc = account(w, o.accountId);
  if (!acc || acc.ownerId !== o.bidder) return 'Okänt konto för budgivaren.';
  if (o.mandatory) {
    if (o.minAcceptance > 0) return 'Ett budpliktsbud får inte ha några villkor (acceptansnivå måste vara 0).';
    const hp = c.highestPaid[o.bidder];
    if (hp && w.day - hp.day <= SIX_MONTHS && o.pricePerShare < hp.price - 1e-9)
      return `Budpriset måste vara minst det högsta pris du betalat de senaste sex månaderna (${hp.price.toFixed(2)} ${c.currency}).`;
  }
  const own = acc.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((s, p) => s + p.qty, 0);
  const costSEK = toSEK((totalShares(c) - own) * o.pricePerShare, c.currency, w.macro);
  if (costSEK > acc.cashSEK + 1e-6) return `Budet saknar finansiering: det kan kosta ${fmt(costSEK)} kr men kontot har ${fmt(acc.cashSEK)} kr.`;
  return null;
}
const fmt = (v: number) => Math.round(v).toLocaleString('sv-SE');

/** Registrerar ett bud. Lägre öppna bud på samma bolag blir överbjudna. Kursen rör sig mot budpriset. */
export function registerOffer(w: World, o: Offer): World {
  const offers = w.offers.map((x) => (x.companyId === o.companyId && x.status === 'öppen' && x.pricePerShare < o.pricePerShare ? { ...x, status: 'överbjuden' as const } : x));
  const companies = w.companies.map((c) => (c.id === o.companyId ? { ...c, price: Math.max(c.price, o.pricePerShare * 0.98) } : c));
  const c = company(w, o.companyId)!;
  const bidderName = w.players.find((p) => p.id === o.bidder)?.name ?? o.bidder;
  const premium = o.pricePerShare / c.price - 1;
  return {
    ...w, offers: [...offers, o], companies,
    news: [...w.news, { day: w.day, title: `${bidderName} lägger bud på ${c.name}`, body: `${o.mandatory ? 'Budpliktsbud' : 'Offentligt uppköpserbjudande'}: ${o.pricePerShare.toFixed(2)} ${c.currency} per aktie (premie ${(premium * 100).toFixed(0)} %). Acceptfristen löper till dag ${o.closeDay}.`, companyId: c.id, tone: 'regel' }],
  };
}

function addPosition(a: Account, companyId: string, cls: string, qty: number, pxSEK: number): Account {
  const pos = a.positions.find((p) => p.companyId === companyId && p.cls === cls);
  if (!pos) return { ...a, positions: [...a.positions, { companyId, cls, qty, avgCost: pxSEK }] };
  const nq = pos.qty + qty;
  return { ...a, positions: a.positions.map((p) => (p === pos ? { ...p, qty: nq, avgCost: (p.avgCost * p.qty + pxSEK * qty) / nq } : p)) };
}

/** Avgör ett bud vid acceptfristens slut. `accept` kan injiceras (tester). */
export function resolveOffer(w: World, o: Offer, accept?: (premium: number, competing: boolean) => number): World {
  const c = company(w, o.companyId);
  const idx = w.offers.findIndex((x) => x.id === o.id);
  if (!c || idx < 0 || w.offers[idx].status !== 'öppen') return w;
  const setStatus = (ww: World, status: Offer['status']) => ({ ...ww, offers: ww.offers.map((x) => (x.id === o.id ? { ...x, status } : x)) });
  const base = c.history.length > 25 ? c.history[c.history.length - 25] : c.history[0];
  const premium = o.pricePerShare / base - 1;
  const competing = w.offers.some((x) => x.companyId === o.companyId && x.id !== o.id && x.status === 'öppen');
  const rate = accept ? accept(premium, competing) : acceptanceRate(premium, premium > 0.3, competing);
  const total = totalShares(c);
  const pxSEK = toSEK(o.pricePerShare, c.currency, w.macro);
  const bidderAcc = account(w, o.accountId)!;
  const bidderHeld = bidderAcc.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((s, p) => s + p.qty, 0);
  // Andra spelares konton: AI accepterar vid hög premie, människor säljer själva på marknaden.
  const humanIds = new Set(w.players.filter((p) => p.isHuman).map((p) => p.id));
  const tenderingAccounts = w.accounts.filter((a) => a.id !== o.accountId && a.ownerId !== o.bidder && !humanIds.has(a.ownerId) && premium >= 0.25);
  const free = total - longQty(w.accounts, c.id);
  const fromFree = Math.floor(free * rate);
  const fromAccounts = tenderingAccounts.reduce((s, a) => s + a.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((x, p) => x + p.qty, 0), 0);
  const after = (bidderHeld + fromFree + fromAccounts) / total;
  if ((!o.mandatory && after < o.minAcceptance) || (fromFree + fromAccounts) * pxSEK > bidderAcc.cashSEK) {
    return { ...setStatus(w, 'misslyckad'), news: [...w.news, { day: w.day, title: `Budet på ${c.name} föll`, body: `Endast ${(after * 100).toFixed(1)} % nåddes, villkoret var ${(o.minAcceptance * 100).toFixed(0)} %.`, companyId: c.id, tone: 'regel' }] };
  }
  // Fördela fria aktier per aktieslag proportionellt.
  let accounts = w.accounts.map((a) => {
    if (!tenderingAccounts.includes(a)) return a;
    const sold = a.positions.filter((p) => p.companyId === c.id && p.qty > 0);
    const proceeds = sold.reduce((s, p) => s + p.qty * pxSEK, 0);
    const gain = sold.reduce((s, p) => s + p.qty * (pxSEK - p.avgCost), 0);
    return { ...a, cashSEK: a.cashSEK + proceeds, realizedGainsYTD: a.realizedGainsYTD + gain, positions: a.positions.filter((p) => !sold.includes(p)) };
  });
  let bidder = accounts.find((a) => a.id === o.accountId)!;
  const tenderedByClass = new Map<string, number>();
  for (const a of tenderingAccounts) for (const p of a.positions) if (p.companyId === c.id && p.qty > 0) tenderedByClass.set(p.cls, (tenderedByClass.get(p.cls) ?? 0) + p.qty);
  let freeLeft = fromFree;
  c.shareClasses.forEach((sc, i) => {
    const q = i === c.shareClasses.length - 1 ? freeLeft : Math.floor(fromFree * (sc.shares / total));
    freeLeft -= q;
    const qty = q + (tenderedByClass.get(sc.cls) ?? 0);
    if (qty > 0) bidder = addPosition(bidder, c.id, sc.cls, qty, pxSEK);
  });
  bidder = { ...bidder, cashSEK: bidder.cashSEK - (fromFree + fromAccounts) * pxSEK };
  accounts = accounts.map((a) => (a.id === bidder.id ? bidder : a));
  let ww: World = setStatus({ ...w, accounts }, 'fullföljd');
  const holdings = holdingsFromAccounts(ww.accounts);
  const votes = voteShare(holdings, o.bidder, c, {});
  const cap = capitalShare(holdings, o.bidder, c);
  ww = {
    ...ww,
    companies: ww.companies.map((x) => {
      if (x.id !== c.id) return x;
      // Kontrollägare: budgivaren om över 50 %, annars behåll tidigare ägare bara om den fortfarande har över 50 %.
      const prev = x.controllerId && x.controllerId !== o.bidder ? voteShare(holdings, x.controllerId, c, {}) : 0;
      return { ...x, price: o.pricePerShare, controllerId: votes > 0.5 ? o.bidder : prev > 0.5 ? x.controllerId : null };
    }),
    pendingMandatory: ww.pendingMandatory.filter((p) => !(p.companyId === c.id && p.owner === o.bidder)),
    news: [...ww.news, { day: w.day, title: `Budet på ${c.name} fullföljs`, body: `Budgivaren äger nu ${(cap * 100).toFixed(1)} % av kapitalet och ${(votes * 100).toFixed(1)} % av rösterna.`, companyId: c.id, tone: 'regel' }],
  };
  const sq = RULES[c.country].squeezeOutThreshold;
  if (votes > sq && cap > sq) ww = squeezeOut(ww, o.bidder, c.id, o.pricePerShare, o.accountId);
  return ww;
}

/** Tvångsinlösen: alla övriga aktier löses in till budpriset och bolaget avnoteras. */
/** keepAccountIds: koncernens övriga konton, som behåller sina aktier. */
export function squeezeOut(w: World, bidder: string, companyId: string, price?: number, bidderAccountId?: string, keepAccountIds: string[] = []): World {
  const c = company(w, companyId)!;
  const px = price ?? c.price;
  const pxSEK = toSEK(px, c.currency, w.macro);
  const total = totalShares(c);
  const bidAccId = bidderAccountId ?? w.accounts.find((a) => a.ownerId === bidder)!.id;
  let accounts = w.accounts.map((a) => {
    if (a.id === bidAccId || keepAccountIds.includes(a.id)) return a;
    const mine = a.positions.filter((p) => p.companyId === c.id);
    if (!mine.length) return a;
    let cash = a.cashSEK, gain = 0;
    for (const p of mine) { cash += p.qty * pxSEK; gain += p.qty * (pxSEK - p.avgCost); }
    return { ...a, cashSEK: cash, realizedGainsYTD: a.realizedGainsYTD + gain, positions: a.positions.filter((p) => p.companyId !== c.id) };
  });
  let bidAcc = accounts.find((a) => a.id === bidAccId)!;
  const keep = accounts.filter((a) => keepAccountIds.includes(a.id) && a.id !== bidAccId);
  const keptOf = (cls?: string) => keep.reduce((s, a) => s + a.positions.filter((p) => p.companyId === c.id && p.qty > 0 && (!cls || p.cls === cls)).reduce((x, p) => x + p.qty, 0), 0);
  const held = bidAcc.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((s, p) => s + p.qty, 0) + keptOf();
  const rest = total - held;
  if (rest > 0) {
    // Fördela resterande per aktieslag.
    for (const sc of c.shareClasses) {
      const have = bidAcc.positions.filter((p) => p.companyId === c.id && p.cls === sc.cls).reduce((s, p) => s + p.qty, 0) + keptOf(sc.cls);
      const need = sc.shares - have;
      if (need > 0) bidAcc = addPosition(bidAcc, c.id, sc.cls, need, pxSEK);
    }
    bidAcc = { ...bidAcc, cashSEK: bidAcc.cashSEK - rest * pxSEK };
    // Räcker inte kassan finansieras inlösen med förvärvslån.
    if (bidAcc.cashSEK < 0) bidAcc = { ...bidAcc, loanSEK: bidAcc.loanSEK - bidAcc.cashSEK, cashSEK: 0 };
  }
  accounts = accounts.map((a) => (a.id === bidAccId ? bidAcc : a));
  return {
    ...w,
    accounts,
    companies: w.companies.map((x) => (x.id === c.id ? { ...x, status: 'delisted' as const, controllerId: bidder, price: px } : x)),
    offers: w.offers.map((x) => (x.companyId === c.id && x.status === 'öppen' ? { ...x, status: 'återkallad' as const } : x)),
    news: [...w.news, { day: w.day, title: `Tvångsinlösen i ${c.name}`, body: `Resterande aktier löses in till ${px.toFixed(2)} ${c.currency}. Bolaget avnoteras från börsen.`, companyId: c.id, tone: 'regel' }],
  };
}

/** Konkurs: långa innehav blir värdelösa, blankningar stängs till 0. */
export function settleBankruptcy(w: World, companyId: string): World {
  const c = company(w, companyId)!;
  const accounts = w.accounts.map((a) => {
    const mine = a.positions.filter((p) => p.companyId === companyId);
    if (!mine.length) return a;
    const gain = mine.reduce((s, p) => s + -p.qty * p.avgCost, 0);
    return { ...a, realizedGainsYTD: a.realizedGainsYTD + gain, positions: a.positions.filter((p) => p.companyId !== companyId) };
  });
  return {
    ...w, accounts,
    companies: w.companies.map((x) => (x.id === companyId ? { ...x, status: 'bankrupt' as const, price: 0.01 } : x)),
    offers: w.offers.map((x) => (x.companyId === companyId && x.status === 'öppen' ? { ...x, status: 'återkallad' as const } : x)),
    news: [...w.news, { day: w.day, title: `${c.name} försätts i konkurs`, body: 'Aktierna är värdelösa. Blankningar stängs automatiskt.', companyId, tone: 'negativ' }],
  };
}

export type { CompanyState };
