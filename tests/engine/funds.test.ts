import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { navPerUnitSEK, stepFunds, MAX_FUND_STAKE } from '../../src/engine/instruments/funds';
import { indexLevel } from '../../src/engine/instruments/options';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 11, startCapitalSEK: 1e8, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES);
const fund = (w: World, id: string) => w.funds.find((f) => f.id === id)!;
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const withIndexMove = (w: World, r: number): World => ({ ...w, indexHistory: [...w.indexHistory, w.indexHistory[w.indexHistory.length - 1] * (1 + r)] });

describe('fonder', () => {
  it('indexfonden följer NORDENINDEX minus avgift', () => {
    let w = base;
    for (let i = 0; i < 60; i++) w = stepDay(w);
    const nav = navPerUnitSEK(w, fund(w, 'fnd-norden'));
    const idx = indexLevel(w) / 10; // båda startar på 100 resp. 1000
    expect(Math.abs(nav / idx - 1)).toBeLessThan(0.02);
  });
  it('bull3 rör sig tre gånger indexets dagsrörelse, bear3 tvärtom', () => {
    const w = stepFunds(withIndexMove(base, 0.01), base.macro);
    expect(fund(w, 'fnd-bull3').navSEK / 100 - 1).toBeCloseTo(0.03, 3);
    expect(fund(w, 'fnd-bear3').navSEK / 100 - 1).toBeCloseTo(-0.03, 3);
  });
  it('hävstång urholkas i sidledes marknad men blir aldrig noll eller negativ', () => {
    let w = base;
    for (let i = 0; i < 500; i++) { const prev = w; w = stepFunds(withIndexMove(w, i % 2 ? 0.04 : -0.0385), prev.macro); }
    const b = fund(w, 'fnd-bull3');
    expect(b.navSEK).toBeLessThan(100);
    expect(b.navSEK).toBeGreaterThan(0);
  });
  it('fondandelar kan köpas på ISK men inte blankas', () => {
    const w = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: 1e6 } : a)) };
    expect(applyAction(w, { type: 'deriv', accountId: 'p-isk', key: 'FND:fnd-norden', qty: 100 }).error).toBeUndefined();
    expect(applyAction(w, { type: 'deriv', accountId: 'p-af', key: 'FND:fnd-norden', qty: -1 }).error).toBe('Obligationer och fonder kan inte blankas.');
  });
  it('egen fond: start, handel och 10 %-regeln', () => {
    let w = applyAction(base, { type: 'startFund', name: 'Raiderfonden', seedSEK: 5e7 }).world;
    const f = w.funds.find((x) => x.kind === 'egen')!;
    expect(f.managerId).toBe('p');
    expect(af(w).cashSEK).toBeCloseTo(af(base).cashSEK - 5e7, 0);
    expect(af(w).derivs.find((p) => p.key === `FND:${f.id}`)!.qty).toBeCloseTo(5e5, 0);
    expect(applyAction(w, { type: 'startFund', name: 'Två', seedSEK: 1e6 }).error).toBe('Du förvaltar redan en fond.');
    const small = w.companies.find((c) => c.list === 'Small')!;
    const cls = small.shareClasses.find((s) => s.listed)!.cls;
    const total = small.shareClasses.reduce((s, x) => s + x.shares, 0);
    expect(applyAction(w, { type: 'fundTrade', fundId: f.id, companyId: small.id, cls, qty: Math.ceil(total * (MAX_FUND_STAKE + 0.01)) }).error).toBe('En fond får äga högst 10 % av ett bolag.');
    const big = w.companies.find((c) => c.id === 'se-volv')!;
    const r = applyAction(w, { type: 'fundTrade', fundId: f.id, companyId: big.id, cls: big.shareClasses.find((s) => s.listed)!.cls, qty: 10000 });
    expect(r.error).toBeUndefined();
    w = r.world;
    expect(w.funds.find((x) => x.id === f.id)!.holdings[0].qty).toBe(10000);
  });
  it('överavkastning ger inflöde och prestationsarvode vid årsskiftet', () => {
    let w = applyAction(base, { type: 'startFund', name: 'Raiderfonden', seedSEK: 5e7 }).world;
    const id = w.funds.find((x) => x.kind === 'egen')!.id;
    // Fonden har gått 30 % bättre än index i år.
    w = { ...w, funds: w.funds.map((f) => (f.id === id ? { ...f, cashSEK: f.cashSEK * 1.3 } : f)) };
    const units0 = fund(w, id).units, cash0 = af(w).cashSEK;
    const q = stepFunds({ ...w, day: 63 }, w.macro);
    expect(fund(q, id).units).toBeGreaterThan(units0);
    const y = stepFunds({ ...w, day: 252 }, w.macro);
    expect(af(y).cashSEK).toBeGreaterThan(cash0);
  });
});
