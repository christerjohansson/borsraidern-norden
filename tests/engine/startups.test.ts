import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay, netWorthSEK } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { applyOutcome, openRound, startupValueSEK } from '../../src/engine/capital/startups';
import { settleIpos } from '../../src/engine/capital/ipo';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 51, startCapitalSEK: 1e8, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const withRound = (w: World, id: string) => openRound(w, id);

describe('startups', () => {
  it('investering i en runda ger aktier till rundans pris', () => {
    const s0 = base.startups[0];
    let w = withRound(base, s0.id);
    const r = w.startups.find((s) => s.id === s0.id)!.round!;
    const res = applyAction(w, { type: 'invest', startupId: s0.id, amountSEK: 1e6 });
    expect(res.error).toBeUndefined();
    w = res.world;
    expect(af(base).cashSEK - af(w).cashSEK).toBeCloseTo(1e6, 0);
    expect(w.startups.find((s) => s.id === s0.id)!.investors.p).toBeCloseTo(1e6 / r.pricePerShare, 3);
    expect(applyAction(w, { type: 'invest', startupId: s0.id, amountSEK: 1000 }).error).toBe('Minsta investering är 100 000 kr.');
    expect(applyAction(base, { type: 'invest', startupId: base.startups[1].id, amountSEK: 1e6 }).error).toBe('Bolaget tar inte in pengar just nu.');
  });
  it('konkurs skriver ned till noll och bokar förlust', () => {
    const id = base.startups[0].id;
    let w = applyAction(withRound(base, id), { type: 'invest', startupId: id, amountSEK: 2e6 }).world;
    const g0 = af(w).realizedGainsYTD;
    w = applyOutcome(w, id, 'konkurs');
    expect(w.startups.find((s) => s.id === id)!.status).toBe('konkurs');
    expect(startupValueSEK(w, 'p')).toBe(0);
    expect(af(w).realizedGainsYTD).toBeCloseTo(g0 - 2e6, 0);
  });
  it('framgång höjer värderingen och nettoförmögenheten', () => {
    const id = base.startups[0].id;
    let w = applyAction(withRound(base, id), { type: 'invest', startupId: id, amountSEK: 2e6 }).world;
    const v0 = startupValueSEK(w, 'p'), nw0 = netWorthSEK(w, 'p');
    w = applyOutcome(w, id, 'framgång');
    expect(startupValueSEK(w, 'p')).toBeGreaterThan(v0);
    expect(netWorthSEK(w, 'p')).toBeGreaterThan(nw0);
  });
  it('en färdig startup noteras på First North efter börsintroduktionen och investerarnas aktier blir positioner', () => {
    const c = base.startups.find((s) => s.stage === 'C')!;
    let w: World = { ...base, startups: base.startups.map((s) => (s.id === c.id ? { ...s, investors: { ...s.investors, p: 100_000 }, costSEK: { p: 1e6 } } : s)) };
    w = applyOutcome(w, c.id, 'framgång');
    w = settleIpos({ ...w, day: w.ipos[0].closeDay });
    const s = w.startups.find((x) => x.id === c.id)!;
    expect(s.status).toBe('noterad');
    const co = w.companies.find((x) => x.id === s.companyId)!;
    expect(co.list).toBe('FirstNorth'); expect(co.status).toBe('listed');
    expect(af(w).positions.find((p) => p.companyId === co.id)!.qty).toBe(100_000);
  });
  it('efter några år har startups utvecklats av sig själva', () => {
    let w = base;
    for (let d = 0; d < 252 * 4; d++) w = stepDay(w);
    expect(w.startups.some((s) => s.status !== 'aktiv' || s.stage !== base.startups.find((x) => x.id === s.id)?.stage)).toBe(true);
    expect(w.startups.length).toBeGreaterThan(base.startups.length);
  });
});

import { nextIndexValue } from '../../src/engine/world';
describe('kedjat index', () => {
  it('nya bolag och ändrat antal aktier ger inget hopp i indexet', () => {
    let w = stepDay(base);
    const prev = w.indexHistory.at(-1)!;
    const same = nextIndexValue(w, prev);
    const c = base.startups.find((s) => s.stage === 'C')!;
    const listed = applyOutcome({ ...w, startups: w.startups.map((s) => (s.id === c.id ? { ...s, valuationSEK: 5e12 } : s)) }, c.id, 'framgång');
    expect(nextIndexValue(listed, prev)).toBeCloseTo(same, 6);
    const doubled = { ...w, companies: w.companies.map((x, i) => (i === 0 ? { ...x, shareClasses: x.shareClasses.map((s) => ({ ...s, shares: s.shares * 2 })) } : x)) };
    const r0 = same / prev - 1, r1 = nextIndexValue(doubled, prev) / prev - 1;
    expect(Math.abs(r1 - r0)).toBeLessThan(0.05);
  });
});
