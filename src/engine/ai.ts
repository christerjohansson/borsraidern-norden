import type { Action, AiPlayer, CompanyState, World } from './types';
import type { Rng } from './rng';
import { fairValuePerShare } from './pricing';
import { totalShares, marketCapLocal } from './company';
import { toSEK } from './money';
import { holdingsFromAccounts, voteShare, totalVotes } from './ownership';
import { marginStatus, isShortable } from './accounts';
import { RULES } from '../data/rules';
import { createRng } from './rng';
import { expiries, strikes, optionKey, optionUnderlyings, optionValueSEK, indexLevel } from './instruments/options';
import { OPTION_CONTRACT } from './instruments/trading';

const listedClass = (c: CompanyState, preferVotes = false) => {
  const l = c.shareClasses.filter((s) => s.listed);
  return (preferVotes ? [...l].sort((a, b) => b.votesPerShare - a.votesPerShare) : [...l].sort((a, b) => b.shares - a.shares))[0];
};

/** Begränsar ett köp så att röstandelen hamnar strax under nästa budpliktsgräns. */
export function capToMandatory(w: World, owner: string, c: CompanyState, cls: string, qty: number): number {
  const h = holdingsFromAccounts(w.accounts);
  const now = voteShare(h, owner, c, {});
  const next = RULES[c.country].mandatoryBidThresholds.find((t) => t > now + 1e-9);
  if (next === undefined) return qty;
  const vps = c.shareClasses.find((s) => s.cls === cls)?.votesPerShare ?? 1;
  if (vps === 0) return qty;
  const room = Math.floor(((next - 0.002) - now) * totalVotes(c) / vps);
  return Math.max(0, Math.min(qty, room));
}

/** Väljer AI-spelarens åtgärder för dagen. */
export function decide(ai: AiPlayer, w: World, rng: Rng): Action[] {
  const acc = w.accounts.find((a) => a.id === ai.accountId);
  if (!acc) return [];
  const actions: Action[] = [];
  const listed = w.companies.filter((c) => c.status === 'listed');
  const pos = (cid: string) => acc.positions.filter((p) => p.companyId === cid).reduce((s, p) => s + p.qty, 0);
  // Riskviljan skalar hur stora poster motspelaren tar (0,5–1,5 gånger).
  const budget = acc.cashSEK * (0.03 + 0.05 * ai.aggression) * (0.5 + (ai.risk ?? 0.5));

  const buy = (c: CompanyState, valueSEK: number, preferVotes = false) => {
    const sc = listedClass(c, preferVotes);
    const px = toSEK(c.price, c.currency, w.macro);
    let qty = Math.floor(Math.min(valueSEK, acc.cashSEK * 0.9) / px);
    qty = Math.min(qty, Math.floor(c.dailyLiquidity * totalShares(c) * 0.5));
    qty = capToMandatory(w, ai.id, c, sc.cls, qty);
    if (qty > 0) actions.push({ type: 'order', accountId: acc.id, companyId: c.id, cls: sc.cls, qty });
  };
  const sell = (c: CompanyState, fraction: number) => {
    for (const p of acc.positions.filter((x) => x.companyId === c.id && x.qty > 0)) {
      const qty = Math.min(p.qty, Math.max(1, Math.floor(p.qty * fraction)), Math.floor(c.dailyLiquidity * totalShares(c) * 0.5));
      if (qty > 0) actions.push({ type: 'order', accountId: acc.id, companyId: c.id, cls: p.cls, qty: -qty });
    }
  };

  // Gemensamt för raider: reagera på varje människa i spelarordning (i enspelarläget exakt som förut).
  if (ai.style === 'raider' || (ai.style === 'industriell' && Object.values(ai.grudge ?? {}).some((g) => g > 0))) for (const human of w.players.filter((p) => p.isHuman)) {
    const humanAcc = w.accounts.find((a) => a.ownerId === human.id);
    if (!humanAcc) continue;
    for (const o of w.offers.filter((x) => x.status === 'öppen' && x.bidder === human.id)) {
      const c = w.companies.find((x) => x.id === o.companyId);
      if (!c) continue;
      const stake = pos(c.id) / totalShares(c);
      // En arg motspelare bjuder emot även utan stor post, och med högre premie.
      const g = ai.grudge?.[human.id] ?? 0;
      if ((stake >= 0.1 || g > 0) && rng.next() < ai.aggression) {
        const price = o.pricePerShare * (1.05 + 0.05 * rng.next() + 0.1 * g);
        const cost = toSEK((totalShares(c) - pos(c.id)) * price, c.currency, w.macro);
        if (cost <= acc.cashSEK) actions.push({ type: 'offer', offer: { bidder: ai.id, accountId: acc.id, companyId: c.id, pricePerShare: price, consideration: 'kontant', minAcceptance: 0.5, durationDays: 25 } });
      }
    }
    const ms = marginStatus(humanAcc, w.companies, w.macro);
    if (ms.call && rng.next() < 0.5 + 0.5 * ai.aggression) {
      const biggest = [...humanAcc.positions].filter((p) => p.qty > 0).sort((a, b) => b.qty - a.qty)[0];
      const c = biggest && w.companies.find((x) => x.id === biggest.companyId);
      if (c && c.status === 'listed' && isShortable(c)) {
        const qty = Math.max(1, Math.floor(c.dailyLiquidity * totalShares(c) * 0.3));
        actions.push({ type: 'order', accountId: acc.id, companyId: c.id, cls: listedClass(c).cls, qty: -qty });
      }
    }
  }  // Budstrid mellan motspelare: en raider med en post bjuder över andra motspelares bud.
  if (ai.style === 'raider') for (const o of w.offers.filter((x) => x.status === 'öppen' && x.bidder !== ai.id && !w.players.some((p) => p.id === x.bidder && p.isHuman))) {
    const c = w.companies.find((x) => x.id === o.companyId);
    if (!c || c.status !== 'listed') continue;
    // Bjud bara över det högsta öppna budet, aldrig när det egna budet redan leder, och aldrig långt över verkligt värde.
    const open = w.offers.filter((x) => x.companyId === c.id && x.status === 'öppen');
    if (open.some((x) => x.bidder === ai.id) || open.some((x) => x.pricePerShare > o.pricePerShare)) continue;
    if (o.pricePerShare * 1.05 > fairValuePerShare(c, w.macro) * 1.5) continue;
    if (pos(c.id) / totalShares(c) >= 0.1 && rng.next() < ai.aggression) {
      const price = o.pricePerShare * (1.05 + 0.05 * rng.next());
      const cost = toSEK((totalShares(c) - pos(c.id)) * price, c.currency, w.macro);
      if (cost <= acc.cashSEK) actions.push({ type: 'offer', offer: { bidder: ai.id, accountId: acc.id, companyId: c.id, pricePerShare: price, consideration: 'kontant', minAcceptance: 0.5, durationDays: 25 } });
    }
  }


  // Instrument (egen slumpström så att aktiehandeln är oförändrad): raider och spekulant köper köpoptioner,
  // försiktiga AI köper skyddande indexsäljoptioner när stämningen är dålig.
  const side = createRng((w.day * 40503 + ai.id.charCodeAt(ai.id.length - 1) * 7919) >>> 0);
  if (acc.type === 'AF' && side.next() < 0.04 && !acc.derivs?.some((p) => p.kind === 'option')) {
    const exp = expiries(w.day)[1];
    if (ai.style === 'raider' || ai.style === 'spekulant') {
      const und = optionUnderlyings(w).filter((id) => id !== 'IDX');
      const held = und.filter((id) => pos(id) > 0);
      const id = held.length && ai.style === 'raider' ? held[Math.floor(side.next() * held.length)] : und[Math.floor(side.next() * und.length)];
      const c = w.companies.find((x) => x.id === id);
      if (c) {
        const key = optionKey(c.id, true, strikes(c.price)[5], exp);
        const prem = optionValueSEK(w, key) * OPTION_CONTRACT;
        const qty = prem > 0 ? Math.min(500, Math.floor((acc.cashSEK * 0.02) / prem)) : 0;
        if (qty > 0) actions.push({ type: 'deriv', accountId: acc.id, key, qty });
      }
    } else if (w.macro.sentiment < -0.3) {
      const key = optionKey('IDX', false, strikes(indexLevel(w))[3], exp);
      const prem = optionValueSEK(w, key) * OPTION_CONTRACT;
      const qty = prem > 0 ? Math.min(500, Math.floor((acc.cashSEK * 0.01) / prem)) : 0;
      if (qty > 0) actions.push({ type: 'deriv', accountId: acc.id, key, qty });
    }
  }

  // Kapitalmarknad (samma egna slumpström): teckna i börsintroduktioner och investera i startups.
  if (acc.type === 'AF') {
    for (const ipo of w.ipos ?? []) {
      if (ipo.status !== 'öppen' || ipo.subscriptions[acc.id] || side.next() > 0.35) continue;
      const c = w.companies.find((x) => x.id === ipo.companyId);
      if (!c) continue;
      const px = toSEK(ipo.priceLocal, c.currency, w.macro);
      const qty = Math.floor(Math.min(acc.cashSEK * (0.01 + 0.02 * ai.aggression), ipo.sharesOffered * px * 0.3) / px);
      if (qty > 0) actions.push({ type: 'subscribe', ipoId: ipo.id, accountId: acc.id, qty });
    }
    if (ai.style !== 'värdeinvesterare' && side.next() < 0.03) {
      const open = (w.startups ?? []).filter((s) => s.status === 'aktiv' && s.round && s.round.closeDay >= w.day && s.round.amountSEK - s.round.raisedSEK >= 100_000);
      const s = open[Math.floor(side.next() * open.length)];
      if (s?.round) {
        const amount = Math.floor(Math.min(s.round.amountSEK - s.round.raisedSEK, acc.cashSEK * 0.01));
        if (amount >= 100_000) actions.push({ type: 'invest', startupId: s.id, amountSEK: amount, owner: ai.id });
      }
    }
  }

  // Handla bara ibland – annars blir AI:n överaktiv.
  if (rng.next() > 0.25 + 0.5 * ai.aggression) return actions;
  // Varannan dragning görs bland favoritbranscherna och hemmamarknaden.
  const fav = listed.filter((c) => ai.sectors?.includes(c.sector) || c.country === ai.home);
  const sample = Array.from({ length: Math.min(12, listed.length) }, (_, k) => { const from = k % 2 === 0 && fav.length ? fav : listed; return from[Math.floor(rng.next() * from.length)]; });

  switch (ai.style) {
    case 'värdeinvesterare': {
      for (const c of sample) {
        const r = c.price / fairValuePerShare(c, w.macro);
        if (r < 0.7) buy(c, budget);
        else if (r > 1.3 && pos(c.id) > 0) sell(c, 0.5);
      }
      break;
    }
    case 'spekulant': {
      for (const c of sample) {
        const h = c.history;
        if (h.length < 21) continue;
        const mom = h[h.length - 1] / h[h.length - 21] - 1;
        if (mom > 0.08) buy(c, budget * 0.5);
        else if (mom < -0.08 && pos(c.id) > 0) sell(c, 1);
      }
      break;
    }
    case 'industriell': {
      const mySectors = new Set(acc.positions.map((p) => w.companies.find((c) => c.id === p.companyId)?.sector));
      for (const c of sample) if ((mySectors.size === 0 || mySectors.has(c.sector)) && c.price < fairValuePerShare(c, w.macro)) buy(c, budget, true);
      // Strategisk köpare: lägger ibland bud på ett bolag i samma bransch där den redan har en post.
      for (const p of acc.positions.filter((x) => x.qty > 0)) {
        const c = w.companies.find((x) => x.id === p.companyId);
        if (!c || c.status !== 'listed' || w.offers.some((o) => o.companyId === c.id && o.status === 'öppen')) continue;
        if (p.qty / totalShares(c) > 0.03 && rng.next() < 0.004 * ai.aggression) {
          const price = c.price * (1.3 + 0.1 * rng.next());
          if (toSEK((totalShares(c) - p.qty) * price, c.currency, w.macro) <= acc.cashSEK) actions.push({ type: 'offer', offer: { bidder: ai.id, accountId: acc.id, companyId: c.id, pricePerShare: price, consideration: 'kontant', minAcceptance: 0.9, durationDays: 30 } });
        }
      }
      break;
    }
    case 'tillväxt': {
      // Köper bolaget med starkast trend över 60 börsdagar och säljer det som börjat falla.
      const trend = (c: CompanyState) => (c.history.length > 60 ? c.history[c.history.length - 1] / c.history[c.history.length - 61] - 1 : 0);
      const best = listed.filter((c) => trend(c) > 0.1).sort((a, b) => trend(b) - trend(a))[0];
      if (best) buy(best, budget);
      for (const c of listed) if (pos(c.id) > 0 && trend(c) < 0) sell(c, 0.5);
      break;
    }
    case 'aktivist': {
      // Bygger en post på 10–12 % i undervärderade bolag för att kunna driva förslag på stämman.
      for (const c of listed) {
        const stake = pos(c.id) / totalShares(c);
        if (c.price / fairValuePerShare(c, w.macro) < 0.8 && stake < 0.12) {
          const room = toSEK((0.12 - stake) * totalShares(c) * c.price, c.currency, w.macro);
          buy(c, Math.min(budget * 2, room));
        }
      }
      break;
    }
    case 'pensionsförvaltare': {
      // Köper de största bolagen brett och säljer nästan aldrig.
      const cap = (c: CompanyState) => toSEK(marketCapLocal(c), c.currency, w.macro);
      const top = [...listed].sort((a, b) => cap(b) - cap(a)).slice(0, Math.min(10, Math.ceil(listed.length * 0.4)));
      for (const c of top) if (c.price / fairValuePerShare(c, w.macro) < 1.3) buy(c, budget * 0.5);
      break;
    }
    case 'bankir': {
      for (const c of listed.filter((x) => x.sector === 'bank' || x.sector === 'forsakring')) {
        const r = c.price / fairValuePerShare(c, w.macro);
        if (r < 1.2) buy(c, budget * 1.5);
        else if (r > 1.6 && pos(c.id) > 0) sell(c, 0.3);
      }
      break;
    }
    case 'ägarsfär': {
      // Köper röststarka aktier i sina branscher och säljer aldrig.
      const pref = ai.sectors?.length ? listed.filter((c) => ai.sectors!.includes(c.sector)) : listed;
      for (const c of pref.length ? pref : listed) if (c.price < fairValuePerShare(c, w.macro)) buy(c, budget, true);
      break;
    }
    case 'algoritmhandlare': {
      // Små affärer på kursrörelser över fem börsdagar.
      for (const c of listed) {
        const h = c.history;
        if (h.length < 6) continue;
        const r5 = h[h.length - 1] / h[h.length - 6] - 1;
        if (r5 < -0.05) buy(c, budget * 0.3);
        else if (r5 > 0.05 && pos(c.id) > 0) sell(c, 0.5);
      }
      break;
    }
    case 'blankare': {
      // Blankar övervärderade bolag och täcker när kursen närmat sig verkligt värde.
      for (const c of listed) {
        const r = c.price / fairValuePerShare(c, w.macro);
        const p = pos(c.id);
        const liq = Math.floor(c.dailyLiquidity * totalShares(c) * 0.3);
        const sc = listedClass(c);
        if (r > 1.4 && p >= 0 && isShortable(c)) {
          const qty = Math.min(liq, Math.floor((budget * 0.5) / toSEK(c.price, c.currency, w.macro)));
          if (qty > 0) actions.push({ type: 'order', accountId: acc.id, companyId: c.id, cls: sc.cls, qty: -qty });
        } else if (r < 1.1 && p < 0) {
          for (const q of acc.positions.filter((x) => x.companyId === c.id && x.qty < 0)) {
            const qty = Math.min(-q.qty, Math.max(1, liq));
            if (qty > 0) actions.push({ type: 'order', accountId: acc.id, companyId: c.id, cls: q.cls, qty });
          }
        }
      }
      break;
    }
    case 'raider': {
      // Raidern fokuserar på ett mål i taget: bygger post upp mot budpliktsgränsen och lägger sedan bud.
      const affordable = listed.filter((c) => toSEK(marketCapLocal(c), c.currency, w.macro) < acc.cashSEK * 2.5);
      const held = acc.positions.filter((p) => p.qty > 0).map((p) => w.companies.find((x) => x.id === p.companyId)!).filter((x) => x && x.status === 'listed');
      let target = held.sort((a, b) => pos(b.id) / totalShares(b) - pos(a.id) / totalShares(a))[0];
      if (!target && affordable.length) {
        const cands = Array.from({ length: Math.min(10, affordable.length) }, () => affordable[Math.floor(rng.next() * affordable.length)]);
        target = cands.sort((a, b) => a.price / fairValuePerShare(a, w.macro) - b.price / fairValuePerShare(b, w.macro))[0];
      }
      if (target) {
        const r = target.price / fairValuePerShare(target, w.macro);
        const v = voteShare(holdingsFromAccounts(w.accounts), ai.id, target, {});
        const hasOpen = w.offers.some((o) => o.companyId === target.id && o.status === 'öppen');
        if (r < 1.15) buy(target, acc.cashSEK * 0.2, true);
        if (v > 0.03 && !hasOpen && rng.next() < 0.03 * ai.aggression) {
          const price = target.price * (1.25 + 0.15 * rng.next());
          const cost = toSEK((totalShares(target) - pos(target.id)) * price, target.currency, w.macro);
          if (cost <= acc.cashSEK) actions.push({ type: 'offer', offer: { bidder: ai.id, accountId: acc.id, companyId: target.id, pricePerShare: price, consideration: 'kontant', minAcceptance: 0.5, durationDays: 30 } });
        }
        if (r > 1.5) sell(target, 0.3);
      }
      break;
    }
  }
  return actions;
}
