import { describe, it, expect } from 'vitest';
import { decide, capToMandatory } from '../../src/engine/ai';
import { initCompany, totalShares } from '../../src/engine/company';
import { fairValuePerShare } from '../../src/engine/pricing';
import { newAccount } from '../../src/engine/accounts';
import { createRng } from '../../src/engine/rng';
import type { AiPlayer, Offer } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

const ai = (style: AiPlayer['style'], aggression = 1): AiPlayer => ({ id: 'ai', name: 'Baronessan', style, accountId: 'aa', aggression });

function worldWith(priceFactor: number) {
  const base = initCompany(seed());
  const m = makeWorld([base], []).macro;
  const fair = fairValuePerShare(base, m);
  const c = { ...base, price: fair * priceFactor, history: [fair * priceFactor] };
  const w = makeWorld([c], [newAccount('aa', 'ai', 'AF', 1e10), newAccount('pa', 'p', 'AF', 1e9)]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }, { id: 'ai', name: 'Baronessan', isHuman: false, color: '#0f0', ai: ai('värdeinvesterare') }];
  return w;
}

describe('AI-motspelare', () => {
  it('värdeinvesteraren köper undervärderade bolag men inte övervärderade', () => {
    const buys = (f: number) => decide(ai('värdeinvesterare'), worldWith(f), createRng(1)).filter((a) => a.type === 'order' && a.qty > 0).length;
    expect(buys(0.6)).toBeGreaterThan(0);
    expect(buys(1.4)).toBe(0);
  });
  it('raidern kontrar spelarens bud när den äger minst 10 %', () => {
    const w = worldWith(1);
    const c = w.companies[0];
    w.accounts[0].positions = [{ companyId: c.id, cls: 'B', qty: Math.round(totalShares(c) * 0.12), avgCost: c.price }];
    w.accounts[0].cashSEK = 3e10;
    const o: Offer = { id: 'o1', bidder: 'p', accountId: 'pa', companyId: c.id, pricePerShare: c.price * 1.3, consideration: 'kontant', minAcceptance: 0.5, openDay: 100, closeDay: 130, mandatory: false, status: 'öppen' };
    w.offers = [o];
    const acts = decide(ai('raider'), w, createRng(2));
    const counter = acts.find((a) => a.type === 'offer');
    expect(counter).toBeTruthy();
    if (counter && counter.type === 'offer') expect(counter.offer.pricePerShare).toBeGreaterThan(o.pricePerShare);
  });
  it('raidern blankar spelarens största innehav vid marginalkrav', () => {
    const w = worldWith(1);
    const c = w.companies[0];
    w.accounts[1] = { ...w.accounts[1], cashSEK: 0, loanSEK: 5e8, positions: [{ companyId: c.id, cls: 'B', qty: 5_000_000, avgCost: c.price }] };
    const acts = decide(ai('raider'), w, createRng(3));
    expect(acts.some((a) => a.type === 'order' && a.companyId === c.id && a.qty < 0)).toBe(true);
  });
  it('köp kapas strax under budpliktsgränsen', () => {
    const w = worldWith(0.6);
    const c = w.companies[0];
    // 29 % av rösterna via B-aktier (190M röster totalt → 55.1M B)
    w.accounts[0].positions = [{ companyId: c.id, cls: 'B', qty: 55_000_000, avgCost: c.price }];
    const q = capToMandatory(w, 'ai', c, 'B', 10_000_000);
    expect(q).toBeLessThan(10_000_000);
    const after = (55_000_000 + q) / 190_000_000;
    expect(after).toBeLessThan(0.3);
  });
});
