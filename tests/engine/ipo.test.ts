import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { applyOutcome } from '../../src/engine/capital/startups';
import { settleIpos } from '../../src/engine/capital/ipo';
import { totalShares } from '../../src/engine/company';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 61, startCapitalSEK: 1e10, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;
function withIpo(): { w: World; ipoId: string; companyId: string } {
  const c = base.startups.find((s) => s.stage === 'C')!;
  const w = applyOutcome(base, c.id, 'framgång');
  const ipo = w.ipos[0];
  return { w, ipoId: ipo.id, companyId: ipo.companyId };
}

describe('börsintroduktioner', () => {
  it('färdig startup får en börsintroduktion och noteras efter teckningstiden', () => {
    const { w, companyId } = withIpo();
    expect(w.companies.find((c) => c.id === companyId)!.status).toBe('delisted');
    const s = settleIpos({ ...w, day: w.ipos[0].closeDay });
    expect(s.companies.find((c) => c.id === companyId)!.status).toBe('listed');
    expect(s.ipos[0].status).toBe('klar');
  });
  it('teckning reserverar pengar; tilldelning ger aktier och återbetalar överskott', () => {
    const { w, ipoId, companyId } = withIpo();
    const ipo = w.ipos[0];
    const want = ipo.sharesOffered * 3;
    const r = applyAction(w, { type: 'subscribe', ipoId, accountId: 'p-af', qty: want });
    expect(r.error).toBeUndefined();
    const reserved = acc(w, 'p-af').cashSEK - acc(r.world, 'p-af').cashSEK;
    expect(reserved).toBeGreaterThan(0);
    const s = settleIpos({ ...r.world, day: ipo.closeDay });
    const got = acc(s, 'p-af').positions.find((p) => p.companyId === companyId)?.qty ?? 0;
    expect(got).toBeGreaterThan(0);
    expect(got).toBeLessThanOrEqual(ipo.sharesOffered);
    const paid = acc(w, 'p-af').cashSEK - acc(s, 'p-af').cashSEK;
    expect(paid).toBeCloseTo((got / want) * reserved, -2);
  });
  it('ISK kan teckna', () => {
    const { w, ipoId } = withIpo();
    const ww = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: 1e7 } : a)) };
    expect(applyAction(ww, { type: 'subscribe', ipoId, accountId: 'p-isk', qty: 100 }).error).toBeUndefined();
  });
  it('återintroduktion av ett avnoterat helägt bolag', () => {
    const c = base.companies[0];
    const w: World = { ...base, companies: base.companies.map((x) => (x.id === c.id ? { ...x, status: 'delisted' as const, controllerId: 'p' } : x)),
      accounts: base.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: s.shares, avgCost: 1 })) } : a)) };
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'relist', share: 0.3 } });
    expect(r.error).toBeUndefined();
    const ipo = r.world.ipos.at(-1)!;
    const cash0 = acc(r.world, 'p-af').cashSEK;
    const s = settleIpos({ ...r.world, day: ipo.closeDay });
    const held = acc(s, 'p-af').positions.filter((p) => p.companyId === c.id).reduce((x, p) => x + p.qty, 0);
    expect(held / totalShares(c)).toBeCloseTo(0.7, 2);
    expect(acc(s, 'p-af').cashSEK).toBeGreaterThan(cash0);
    expect(s.companies.find((x) => x.id === c.id)!.status).toBe('listed');
  });
});
