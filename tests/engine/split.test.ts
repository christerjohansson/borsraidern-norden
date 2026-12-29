import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { applyReverseSplit, reverseSplitFactor, checkReverseSplits } from '../../src/engine/split';
import { totalShares } from '../../src/engine/company';
import { optionKey, expiries, strikes, optionValueSEK } from '../../src/engine/instruments/options';
import { OPTION_CONTRACT } from '../../src/engine/instruments/trading';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 9, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const get = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;

function setup(price: number) {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && x.list === 'Small' && !x.fictional)!;
  const cls = c.shareClasses[0].cls;
  const ai = w0.accounts.find((a) => a.ownerId !== HUMAN_ID)!;
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === c.id ? { ...x, price, history: [price * 1.2, price * 1.1, price] } : x)),
    accounts: w0.accounts.map((a) =>
      a.id === 'p-af' ? { ...a, positions: [{ companyId: c.id, cls, qty: 10_005, avgCost: 2 * price }] }
        : a.id === ai.id ? { ...a, positions: [{ companyId: c.id, cls, qty: -2_003, avgCost: price }] } : a),
    offers: [{ id: 'of-1', bidder: ai.ownerId, accountId: ai.id, companyId: c.id, pricePerShare: price * 1.3, consideration: 'kontant', minAcceptance: 0.5, openDay: 0, closeDay: 40, mandatory: false, status: 'öppen' }],
  };
  return { w: setL(w, { alerts: [{ id: 'al-1', companyId: c.id, kind: 'över', price: price * 2 }] }), c, ai };
}
const worth = (w: World, accId: string, cid: string) => {
  const a = acc(w, accId), c = get(w, cid);
  return a.cashSEK + a.positions.filter((p) => p.companyId === cid).reduce((s, p) => s + p.qty * c.price, 0);
};

describe('sammanläggning', () => {
  it('faktorn beror på kursen', () => {
    expect(reverseSplitFactor(0.5)).toBe(10);
    expect(reverseSplitFactor(0.05)).toBe(100);
    expect(reverseSplitFactor(0.005)).toBe(1000);
  });

  it('bevarar värdet för lång och blankad position, kurslarm och bud', () => {
    const { w, c, ai } = setup(0.5);
    const s = applyReverseSplit(w, c.id, 10);
    const c2 = get(s, c.id);
    expect(c2.price).toBeCloseTo(5, 10);
    expect(c2.history.at(-1)).toBeCloseTo(5, 10);
    expect(totalShares(c2)).toBe(Math.floor(totalShares(c) / 10));
    const me = acc(s, 'p-af').positions.find((p) => p.companyId === c.id)!;
    expect(me.qty).toBe(1000);
    expect(me.avgCost).toBeCloseTo(10, 10);
    expect(worth(s, 'p-af', c.id)).toBeCloseTo(worth(w, 'p-af', c.id), 6);
    const short = acc(s, ai.id).positions.find((p) => p.companyId === c.id)!;
    expect(short.qty).toBe(-200);
    expect(worth(s, ai.id, c.id)).toBeCloseTo(worth(w, ai.id, c.id), 6);
    expect(L(s).alerts[0].price).toBeCloseTo(10, 10);
    expect(s.offers[0].pricePerShare).toBeCloseTo(6.5, 10);
    expect(s.news.at(-1)!.title).toMatch(/lägger samman aktierna 1:10/);
  });

  it('optioner på aktien löses in kontant till marknadsvärdet', () => {
    const { w: w0, c } = setup(0.5);
    const key = optionKey(c.id, false, strikes(0.5)[2], expiries(0)[1]);
    const w: World = { ...w0, accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, derivs: [{ key, kind: 'option' as const, qty: 2, avgCost: 0.01 }] } : a)) };
    const value = optionValueSEK(w, key) * OPTION_CONTRACT * 2;
    expect(value).toBeGreaterThan(0);
    const cash0 = acc(w, 'p-af').cashSEK;
    const s = applyReverseSplit(w, c.id, 10);
    expect(acc(s, 'p-af').derivs.some((d) => d.key === key)).toBe(false);
    const fraction = 5 * 0.5; // 10 005 aktier → 1 000 och 5 aktier i kontanter
    expect(acc(s, 'p-af').cashSEK).toBeCloseTo(cash0 + value + fraction, 4);
  });

  it('delar först efter 21 dagar under 1 kr', () => {
    const { w, c } = setup(0.5);
    const w20 = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, belowOneDays: 19 } : x)) };
    const a = checkReverseSplits(w20);
    expect(get(a, c.id).belowOneDays).toBe(20);
    expect(get(a, c.id).price).toBe(0.5);
    const b = checkReverseSplits({ ...a, companies: a.companies.map((x) => (x.id === c.id ? { ...x, belowOneDays: 20 } : x)) });
    expect(get(b, c.id).price).toBeCloseTo(5, 10);
    expect(get(b, c.id).belowOneDays).toBe(0);
    const up = checkReverseSplits({ ...w20, companies: w20.companies.map((x) => (x.id === c.id ? { ...x, price: 1.5 } : x)) });
    expect(get(up, c.id).belowOneDays).toBe(0);
  });
});
