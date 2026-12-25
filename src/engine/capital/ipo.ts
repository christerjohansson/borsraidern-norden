/** Börsintroduktioner: teckning, tilldelning, första handelsdagen och återintroduktion. */
import type { Account, World } from '../types';
import type { IpoOffer } from './types';
import { createRng, hashStr } from '../rng';
import { fairValuePerShare } from '../pricing';
import { toSEK } from '../money';

export const IPO_DAYS = 10;
export const IPO_DISCOUNT = 0.85;

/** Teckningskurs: 85 % av ett snitt av senaste värdering och verkligt värde. */
export function ipoPrice(w: World, companyId: string): number {
  const c = w.companies.find((x) => x.id === companyId)!;
  return IPO_DISCOUNT * (0.5 * c.price + 0.5 * fairValuePerShare(c, w.macro));
}

/** Öppna en börsintroduktion. seller = 'nyemission' (nya aktier) eller konto-id som säljer befintliga aktier. */
export function scheduleIpo(w: World, companyId: string, sharesOffered: number, seller: string): World {
  const ipo: IpoOffer = { id: `ipo-${w.nextId}`, companyId, priceLocal: ipoPrice(w, companyId), sharesOffered: Math.round(sharesOffered), seller, openDay: w.day, closeDay: w.day + IPO_DAYS, subscriptions: {}, status: 'öppen' };
  const c = w.companies.find((x) => x.id === companyId)!;
  return {
    ...w, nextId: w.nextId + 1, ipos: [...w.ipos, ipo],
    news: [...w.news, { day: w.day, title: `${c.name} ska noteras – teckningstiden har börjat`, body: `Teckningskurs ${ipo.priceLocal.toFixed(2).replace('.', ',')} ${c.currency}. Teckna senast dag ${ipo.closeDay}.`, companyId, tone: 'neutral' as const }].slice(-500),
  };
}

/** Teckna aktier i en pågående börsintroduktion. Pengarna reserveras. */
export function subscribe(w: World, ipoId: string, accountId: string, qty: number): { world: World; error?: string } {
  const fail = (error: string) => ({ world: w, error });
  const ipo = w.ipos.find((x) => x.id === ipoId);
  if (!ipo || ipo.status !== 'öppen' || w.day > ipo.closeDay) return fail('Teckningstiden är slut.');
  const acc = w.accounts.find((a) => a.id === accountId);
  if (!acc || (acc.type !== 'AF' && acc.type !== 'ISK')) return fail('Teckning sker på AF-konto eller ISK.');
  if (!Number.isInteger(qty) || qty <= 0) return fail('Ange ett helt antal aktier.');
  const c = w.companies.find((x) => x.id === ipo.companyId)!;
  const cost = qty * toSEK(ipo.priceLocal, c.currency, w.macro);
  if (cost > acc.cashSEK) return fail(`Otillräcklig kassa: teckningen kostar ${Math.round(cost).toLocaleString('sv-SE')} kr.`);
  return {
    world: {
      ...w,
      accounts: w.accounts.map((a) => (a.id === acc.id ? { ...a, cashSEK: a.cashSEK - cost } : a)),
      ipos: w.ipos.map((x) => (x.id === ipoId ? { ...x, subscriptions: { ...x.subscriptions, [accountId]: (x.subscriptions[accountId] ?? 0) + qty }, paidSEK: { ...(x.paidSEK ?? {}), [accountId]: (x.paidSEK?.[accountId] ?? 0) + cost } } : x)),
    },
  };
}

function addShares(a: Account, companyId: string, cls: string, qty: number, pxSEK: number): Account {
  if (qty <= 0) return a;
  const pos = a.positions.find((p) => p.companyId === companyId && p.cls === cls);
  if (!pos) return { ...a, positions: [...a.positions, { companyId, cls, qty, avgCost: pxSEK }] };
  return { ...a, positions: a.positions.map((p) => (p === pos ? { ...p, qty: p.qty + qty, avgCost: (p.avgCost * p.qty + pxSEK * qty) / (p.qty + qty) } : p)) };
}

/** Avsluta börsintroduktioner vars teckningstid gått ut. Egen slumpström för efterfrågan och första dagen. */
export function settleIpos(w0: World): World {
  // Avslutade börsintroduktioner äldre än ett år rensas.
  let w = w0.ipos.some((i) => i.status !== 'öppen' && w0.day - i.closeDay > 252) ? { ...w0, ipos: w0.ipos.filter((i) => i.status === 'öppen' || w0.day - i.closeDay <= 252) } : w0;
  for (let ipo of w.ipos) {
    if (ipo.status !== 'öppen' || ipo.closeDay > w.day) continue;
    const c = w.companies.find((x) => x.id === ipo.companyId);
    const sellerHeld = ipo.seller === 'nyemission' ? Infinity : (w.accounts.find((a) => a.id === ipo.seller)?.positions.filter((p) => p.companyId === ipo.companyId && p.qty > 0).reduce((s, p) => s + p.qty, 0) ?? 0);
    if (!c || c.status !== 'delisted' || sellerHeld <= 0) {
      // Avbruten: alla tecknare får tillbaka sina pengar.
      const paid = ipo.paidSEK ?? {};
      w = { ...w, accounts: w.accounts.map((a) => (paid[a.id] ? { ...a, cashSEK: a.cashSEK + paid[a.id] } : a)), ipos: w.ipos.map((x) => (x.id === ipo.id ? { ...x, status: 'avbruten' as const } : x)) };
      continue;
    }
    if (sellerHeld < ipo.sharesOffered) ipo = { ...ipo, sharesOffered: sellerHeld };
    const rng = createRng((w.day * 131 + ipo.closeDay * 17 + hashStr(c.id)) >>> 0);
    const px = toSEK(ipo.priceLocal, c.currency, w.macro);
    const subs = Object.values(ipo.subscriptions).reduce((s, q) => s + q, 0);
    const market = ipo.sharesOffered * (0.7 + 0.4 * (w.macro.sentiment + 1) + 0.6 * rng.next());
    const total = subs + market;
    const ratio = total > ipo.sharesOffered ? ipo.sharesOffered / total : 1;
    const cls = (c.shareClasses.find((s) => s.listed) ?? c.shareClasses[0]).cls;
    let accounts = w.accounts.map((a) => {
      const want = ipo.subscriptions[a.id];
      if (!want) return a;
      const got = Math.floor(want * ratio);
      return addShares({ ...a, cashSEK: a.cashSEK + (want - got) * px }, c.id, cls, got, px);
    });
    let company = c;
    if (ipo.seller === 'nyemission') {
      company = { ...c, shareClasses: c.shareClasses.map((s) => (s.cls === cls ? { ...s, shares: s.shares + ipo.sharesOffered } : s)), cash: c.cash + ipo.sharesOffered * ipo.priceLocal, equity: c.equity + ipo.sharesOffered * ipo.priceLocal };
    } else {
      let left = ipo.sharesOffered;
      accounts = accounts.map((a) => {
        if (a.id !== ipo.seller) return a;
        const positions = a.positions.map((p) => ({ ...p }));
        for (const p of positions.filter((x) => x.companyId === c.id && x.qty > 0).sort((x, y) => y.qty - x.qty)) {
          const take = Math.min(p.qty, left);
          p.qty -= take; left -= take;
          a = { ...a, realizedGainsYTD: a.realizedGainsYTD + take * (px - p.avgCost) };
        }
        const sold = ipo.sharesOffered - left;
        return { ...a, positions: positions.filter((p) => p.qty !== 0), cashSEK: a.cashSEK + sold * px };
      });
    }
    // Första handelsdagen: kursen hoppar efter efterfrågan och stämning.
    const pop = Math.min(0.4, Math.max(-0.2, 0.15 * w.macro.sentiment + 0.1 * (total / ipo.sharesOffered - 1) + 0.1 * (rng.next() * 2 - 1)));
    const price = ipo.priceLocal * (1 + pop);
    company = { ...company, status: 'listed', price, history: [price] };
    w = {
      ...w, accounts,
      companies: w.companies.map((x) => (x.id === c.id ? company : x)),
      ipos: w.ipos.map((x) => (x.id === ipo.id ? { ...x, status: 'klar' as const } : x)),
      startups: w.startups.map((s) => (s.companyId === c.id ? { ...s, status: 'noterad' as const } : s)),
      news: [...w.news, { day: w.day, title: `${c.name} noteras: ${pop >= 0 ? 'upp' : 'ner'} ${Math.abs(pop * 100).toFixed(0)} % första dagen`, body: `Intresset var ${(total / ipo.sharesOffered).toFixed(1).replace('.', ',')} gånger erbjudandet.`, companyId: c.id, tone: (pop >= 0 ? 'positiv' : 'negativ') as 'positiv' | 'negativ' }].slice(-500),
    };
  }
  return w;
}
