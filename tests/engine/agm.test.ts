import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, HUMAN_ID, stepDay } from '../../src/engine/world';
import { agmDay, holdAgm, stepAgms, CHAIR_MIN, ATTENDANCE, MOTION_NOTICE } from '../../src/engine/agm';
import { controls } from '../../src/engine/corporate';
import { TRADING_DAYS_PER_YEAR } from '../../src/engine/types';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 6, startCapitalSEK: 1e11, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };

/** Ger ägaren en andel av rösterna genom att äga samma andel av varje aktieslag. */
const stake = (c: CompanyState, share: number, avgCost = 1) => c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.floor(sc.shares * share), avgCost }));

function setup(mine: number, ai = 0) {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional && !x.controllerId && x.cash > 0)!;
  const aiP = w0.players.find((p) => p.ai)!;
  const cash = c.price * c.shareClasses.reduce((s, x) => s + x.shares, 0) * 0.2;
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === c.id ? { ...x, cash } : x)),
    accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: stake(c, mine) } : a.id === aiP.ai!.accountId && ai > 0 ? { ...a, positions: stake(c, ai) } : a)),
  };
  return { w, c, aiP };
}
const co = (w: World, id: string) => w.companies.find((x) => x.id === id)!;

describe('årsstämman', () => {
  it('hålls en gång om året före utdelningen', () => {
    const { c } = setup(0);
    const d = agmDay(c);
    expect(d).toBeGreaterThanOrEqual(60);
    expect(d).toBeLessThan(84);
  });
  it('med 25 % av rösterna och 30 % deltagande bland de fria ägarna vinner spelaren ordförandevalet', () => {
    expect(ATTENDANCE).toBe(0.3);
    const { w, c } = setup(0.25);
    const s = applyAction(w, { type: 'agmNominate', companyId: c.id, on: true }).world;
    const r = holdAgm(s, c.id);
    expect(co(r, c.id).chairId).toBe(HUMAN_ID);
    expect(co(r, c.id).controllerId).toBe(HUMAN_ID);
    expect(r.news.some((n) => n.title === `Stämman i ${c.name} väljer Test till ordförande`)).toBe(true);
    expect(controls(r, HUMAN_ID, co(r, c.id))).toBe(true);
  });
  it('med 15 % räcker det inte mot de fria aktieägarna', () => {
    const { w, c } = setup(0.15);
    const s = applyAction(w, { type: 'agmNominate', companyId: c.id, on: true }).world;
    const r = holdAgm(s, c.id);
    expect(co(r, c.id).chairId ?? null).toBe(null);
  });
  it('kandidera kräver minst 10 % av rösterna', () => {
    const { w, c } = setup(0.05);
    expect(applyAction(w, { type: 'agmNominate', companyId: c.id, on: true }).error).toMatch(/10 %/);
  });
  it('ordföranden behåller kontrollen efter en affär så länge innehavet är minst 20 %', () => {
    expect(CHAIR_MIN).toBe(0.2);
    const { w, c } = setup(0.25);
    let s = holdAgm(applyAction(w, { type: 'agmNominate', companyId: c.id, on: true }).world, c.id);
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    s = { ...s, companies: s.companies.map((x) => (x.id === c.id ? { ...x, dailyLiquidity: 1 } : x)) };
    const sold = applyAction(s, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: -Math.floor(c.shareClasses.find((x) => x.cls === cls)!.shares * 0.02) });
    expect(sold.error).toBeUndefined();
    expect(co(sold.world, c.id).controllerId).toBe(HUMAN_ID);
    const most = applyAction(sold.world, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: -Math.floor(c.shareClasses.find((x) => x.cls === cls)!.shares * 0.2) });
    expect(co(most.world, c.id).controllerId).toBe(null);
    expect(co(most.world, c.id).chairId ?? null).toBe(null);
  });
  it('en motspelare med minst 15 % kandiderar själv', () => {
    const { w, c, aiP } = setup(0, 0.4);
    const r = holdAgm(w, c.id);
    expect(co(r, c.id).chairId).toBe(aiP.id);
  });
  it('en aktivist lägger förslag om extra utdelning i ett bolag som spelaren styr', () => {
    const { w, c, aiP } = setup(0.25, 0.12);
    let s = holdAgm(applyAction(w, { type: 'agmNominate', companyId: c.id, on: true }).world, c.id);
    const year = Math.floor(s.day / TRADING_DAYS_PER_YEAR) + 1;
    const cc = co(s, c.id);
    expect([cc.chairId, cc.status, s.players.find((p) => p.id === HUMAN_ID)?.isHuman]).toEqual([HUMAN_ID, 'listed', true]);
    s = stepAgms({ ...s, day: year * TRADING_DAYS_PER_YEAR + agmDay(c) - MOTION_NOTICE });
    expect(s.agm?.motions.some((m) => m.companyId === c.id && m.by === aiP.id)).toBe(true);
    expect(s.news.some((n) => n.title === `Aktivist kräver extra utdelning i ${c.name}`)).toBe(true);
  });
  it('förslaget faller när spelaren röstar nej och går igenom när spelaren röstar ja', () => {
    const { w, c, aiP } = setup(0.25, 0.12);
    let s = holdAgm(applyAction(w, { type: 'agmNominate', companyId: c.id, on: true }).world, c.id);
    s = { ...s, agm: { nominations: [], votes: [], motions: [{ companyId: c.id, by: aiP.id, perShare: 1 }] } };
    const cash0 = co(s, c.id).cash;
    const no = holdAgm(applyAction(s, { type: 'agmVote', companyId: c.id, motion: 'extraUtdelning', yes: false }).world, c.id);
    expect(co(no, c.id).cash).toBeCloseTo(cash0, 0);
    const yes = holdAgm(applyAction(s, { type: 'agmVote', companyId: c.id, motion: 'extraUtdelning', yes: true }).world, c.id);
    expect(co(yes, c.id).cash).toBeLessThan(cash0);
    expect(yes.news.some((n) => n.title.startsWith(`Stämman i ${c.name} beslutar om extra utdelning`))).toBe(true);
  });
  it('stämman hålls på stämmodagen i dagssteget', () => {
    const { w, c } = setup(0.25);
    let s = applyAction(w, { type: 'agmNominate', companyId: c.id, on: true }).world;
    s = { ...s, day: agmDay(c) - 1 };
    s = stepDay(s);
    expect(co(s, c.id).chairId).toBe(HUMAN_ID);
  });
});
