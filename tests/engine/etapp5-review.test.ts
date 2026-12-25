import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { startDay, advanceIntraday, finishDay } from '../../src/engine/intraday';
import { makeDilemma, applyChoice } from '../../src/engine/capital/ethics';
import { applyOutcome } from '../../src/engine/capital/startups';
import { settleIpos } from '../../src/engine/capital/ipo';
import { companyDetail } from '../../src/worker/protocol';
import { newAccount } from '../../src/engine/accounts';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 101, startCapitalSEK: 1e10, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
const target = base.companies.find((c) => c.list === 'Large')!;
const control = (w: World, id: string): World => {
  const c = w.companies.find((x) => x.id === id)!;
  return { ...w, companies: w.companies.map((x) => (x.id === id ? { ...x, controllerId: 'p' } : x)), accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.ceil(s.shares * 0.7), avgCost: 1 })) } : a)) };
};
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;

describe('granskningsfynd etapp 5', () => {
  it('personaloptioner kan inte säljas och VD kan inte utses två gånger', () => {
    let w = applyAction(control(base, target.id), { type: 'corp', actor: 'p', companyId: target.id, op: { kind: 'appointSelf', salarySEK: 1e6, bonusPct: 0, optionsPct: 0.03 } }).world;
    const opt = af(w).derivs.find((d) => d.kind === 'option')!;
    expect(opt.locked).toBe(true);
    expect(applyAction(w, { type: 'deriv', accountId: 'p-af', key: opt.key, qty: -opt.qty }).error).toBe('Personaloptioner kan inte säljas.');
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: target.id, op: { kind: 'appointSelf', salarySEK: 1e6, bonusPct: 0, optionsPct: 0.03 } }).error).toMatch(/redan VD/);
    w = { ...w };
  });
  it('kursras mitt på dagen ligger kvar resten av dagen och i stängningen', () => {
    let w = startDay(control(base, target.id));
    w = advanceIntraday(w, 0.3);
    w = makeDilemma(w, 'miljo');
    const before = w.companies.find((c) => c.id === target.id)!.price;
    w = applyChoice(w, w.dilemmas[0].id, 'tysta', true);
    const to = w.intraday!.to[target.id];
    w = advanceIntraday(w, 0.01);
    expect(w.companies.find((c) => c.id === target.id)!.price).toBeLessThan(before * 0.85);
    expect(finishDay(w).companies.find((c) => c.id === target.id)!.price).toBeCloseTo(to, 6);
    void stepDay;
  });
  it('ett bud mitt på dagen flyttar kursen och den ligger kvar', () => {
    const small = base.companies.filter((c) => c.status === 'listed').sort((a, b) => a.marketCap - b.marketCap)[0];
    let w = advanceIntraday(startDay(base), 0.3);
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: 1e14 } : a)) };
    const bid = w.companies.find((c) => c.id === small.id)!.price * 1.4;
    const r = applyAction(w, { type: 'offer', offer: { bidder: 'p', accountId: 'p-af', companyId: small.id, pricePerShare: bid, consideration: 'kontant', minAcceptance: 0.9 } });
    expect(r.error).toBeUndefined();
    w = advanceIntraday(r.world, 0.2);
    expect(w.companies.find((c) => c.id === small.id)!.price).toBeGreaterThan(bid * 0.9);
  });
  it('dagens stängning syns inte i kursgrafen medan börsen är öppen', () => {
    const w = advanceIntraday(startDay(base), 0.1);
    const d = companyDetail(w, target.id)!;
    expect(d.history.at(-1)).toBeCloseTo(w.companies.find((c) => c.id === target.id)!.price, 9);
  });
  it('öppningskursen tar hänsyn till utdelning som delats ut vid öppning', () => {
    let w = base;
    while (w.day < 83) w = stepDay(w);
    const s = startDay(w);
    const c = s.companies.find((x) => x.id === target.id)!;
    if (c.dividendPerShare > 0) expect(s.intraday!.from[c.id]).toBeLessThan(w.companies.find((x) => x.id === target.id)!.price);
  });
  it('likvidation betalar obligationsägarna fullt och nekas med råvarulager', () => {
    let w = control(base, target.id);
    w = applyAction(w, { type: 'corp', actor: 'p', companyId: target.id, op: { kind: 'issueBond', amountLocal: 1e8, years: 5, convertible: false } }).world;
    const bond = w.bonds.find((b) => b.issuer === target.id)!;
    w = applyAction(w, { type: 'deriv', accountId: 'p-af', key: `BND:${bond.id}`, qty: 100 }).world;
    const cash0 = af(w).cashSEK;
    w = applyAction(w, { type: 'corp', actor: 'p', companyId: target.id, op: { kind: 'liquidate' } }).world;
    expect(af(w).derivs.some((d) => d.key === `BND:${bond.id}`)).toBe(false);
    expect(af(w).cashSEK - cash0).toBeGreaterThan(100 * 1000);
    expect(w.bonds.some((b) => b.id === bond.id)).toBe(false);
  });
  it('bolagets råvarulager ingår i bolagets värde och stoppar likvidation', () => {
    let w = control(base, target.id);
    const acc = { ...newAccount('bolag-x', `company:${target.id}`, 'BOLAG', 1e9) };
    w = { ...w, accounts: [...w.accounts, acc], companies: w.companies.map((c) => (c.id === target.id ? { ...c, investAccountId: 'bolag-x' } : c)) };
    w = applyAction(w, { type: 'deriv', accountId: 'bolag-x', key: 'PHY:GOLD', qty: 1000 }).world;
    w = stepDay(w);
    const c = w.companies.find((x) => x.id === target.id)!;
    expect(c.investValueLocal).toBeGreaterThan(9e8);
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: target.id, op: { kind: 'liquidate' } }).error).toMatch(/Sälj innehaven/);
  });
  it('börsintroduktion i ett bolag som gått i konkurs betalar tillbaka tecknarna', () => {
    const st = base.startups.find((s) => s.stage === 'C')!;
    let w = applyOutcome(base, st.id, 'framgång');
    const ipo = w.ipos[0];
    w = applyAction(w, { type: 'subscribe', ipoId: ipo.id, accountId: 'p-af', qty: 1000 }).world;
    const cash = af(w).cashSEK;
    w = { ...w, day: ipo.closeDay, companies: w.companies.map((c) => (c.id === ipo.companyId ? { ...c, status: 'bankrupt' as const } : c)) };
    w = settleIpos(w);
    expect(w.companies.find((c) => c.id === ipo.companyId)!.status).toBe('bankrupt');
    expect(af(w).cashSEK).toBeGreaterThan(cash);
    expect(af(w).positions.some((p) => p.companyId === ipo.companyId)).toBe(false);
  });
});
