import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { applySplit, splitFactor, checkSplits, HIGH_LIMIT, ABOVE_LIMIT_DAYS } from '../../src/engine/split';
import { totalShares } from '../../src/engine/company';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 9, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const get = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;

function setup(price: number) {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional)!;
  const cls = c.shareClasses[0].cls;
  const ai = w0.accounts.find((a) => a.ownerId !== HUMAN_ID)!;
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === c.id ? { ...x, price, history: [price * 0.9, price], highestPaid: { p: { price: price * 0.95, day: 0 } }, splitBase: price / 3 } : x)),
    accounts: w0.accounts.map((a) =>
      a.id === 'p-af' ? { ...a, positions: [{ companyId: c.id, cls, qty: 1_003, avgCost: price / 2 }] }
        : a.id === ai.id ? { ...a, positions: [{ companyId: c.id, cls, qty: -207, avgCost: price }] } : a),
    offers: [{ id: 'of-1', bidder: ai.ownerId, accountId: ai.id, companyId: c.id, pricePerShare: price * 1.3, consideration: 'kontant', minAcceptance: 0.5, openDay: 0, closeDay: 40, mandatory: false, status: 'öppen' }],
  };
  return { w: setL(w, { alerts: [{ id: 'al-1', companyId: c.id, kind: 'över', price: price * 2 }] }), c, ai };
}
const worth = (w: World, accId: string, cid: string) => {
  const a = acc(w, accId), c = get(w, cid);
  return a.cashSEK + a.positions.filter((p) => p.companyId === cid).reduce((s, p) => s + p.qty * c.price, 0);
};

describe('aktiesplit när kursen blir hög', () => {
  it('gränsen är 1 000 kronor och 100 euro', () => {
    expect(HIGH_LIMIT.SEK).toBe(1000);
    expect(HIGH_LIMIT.EUR).toBe(100);
    expect(HIGH_LIMIT.ISK).toBe(10000);
  });
  it('faktorn beror på hur högt kursen ligger', () => {
    expect(splitFactor(1.2)).toBe(2);
    expect(splitFactor(2.5)).toBe(5);
    expect(splitFactor(6)).toBe(10);
  });
  it('multiplicerar antalet och delar kursen, värdet är oförändrat', () => {
    const { w, c, ai } = setup(3000);
    const s = applySplit(w, c.id, 5);
    const c2 = get(s, c.id);
    expect(c2.price).toBeCloseTo(600, 9);
    expect(c2.history.at(-1)).toBeCloseTo(600, 9);
    expect(totalShares(c2)).toBe(totalShares(c) * 5);
    const me = acc(s, 'p-af').positions.find((p) => p.companyId === c.id)!;
    expect(me.qty).toBe(5_015);
    expect(me.avgCost).toBeCloseTo(300, 9);
    expect(acc(s, ai.id).positions.find((p) => p.companyId === c.id)!.qty).toBe(-1_035);
    expect(worth(s, 'p-af', c.id)).toBeCloseTo(worth(w, 'p-af', c.id), 4);
    expect(worth(s, ai.id, c.id)).toBeCloseTo(worth(w, ai.id, c.id), 4);
  });
  it('skalar bud, kurslarm och högsta betalda pris', () => {
    const { w, c } = setup(3000);
    const s = applySplit(w, c.id, 5);
    expect(s.offers[0].pricePerShare).toBeCloseTo(780, 9);
    expect(L(s).alerts[0].price).toBeCloseTo(1200, 9);
    expect(get(s, c.id).highestPaid.p.price).toBeCloseTo(570, 9);
  });
  it('skriver en nyhet', () => {
    const { w, c } = setup(3000);
    const s = applySplit(w, c.id, 5);
    expect(s.news.at(-1)!.title).toBe(`${c.name} delar upp aktierna 1:5`);
  });
  it('splittar först efter 21 dagar över gränsen', () => {
    const { w, c } = setup(2600);
    let s = w;
    for (let i = 0; i < ABOVE_LIMIT_DAYS - 1; i++) s = checkSplits(s);
    expect(get(s, c.id).price).toBe(2600);
    s = checkSplits(s);
    expect(get(s, c.id).price).toBeCloseTo(520, 9);
    expect(get(s, c.id).aboveLimitDays).toBe(0);
  });
  it('splittar inte ett bolag som redan hade en hög kurs innan den fördubblats', () => {
    const { w, c } = setup(2600);
    let s = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, splitBase: undefined } : x)) };
    for (let i = 0; i < ABOVE_LIMIT_DAYS + 5; i++) s = checkSplits(s);
    expect(get(s, c.id).price).toBe(2600);
    expect(get(s, c.id).splitBase).toBe(2600);
  });
  it('utgångskursen följer med vid split', () => {
    const { w, c } = setup(3000);
    expect(get(applySplit(w, c.id, 5), c.id).splitBase).toBeCloseTo(200, 9);
  });
  it('räknar om från noll när kursen faller under gränsen', () => {
    const { w, c } = setup(1500);
    let s = checkSplits(checkSplits(w));
    expect(get(s, c.id).aboveLimitDays).toBe(2);
    s = { ...s, companies: s.companies.map((x) => (x.id === c.id ? { ...x, price: 900 } : x)) };
    expect(get(checkSplits(s), c.id).aboveLimitDays).toBe(0);
  });
});
