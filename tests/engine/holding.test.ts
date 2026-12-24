import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { dividendTax312 } from '../../src/engine/holding';
import { ALL_COMPANIES } from '../../src/data/companies';
import { totalShares } from '../../src/engine/company';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 9, startCapitalSEK: 1e9, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const mk = () => createWorld(cfg, ALL_COMPANIES.filter((c) => c.country === 'SE' && c.list === 'Small').slice(0, 6));
const holding = (w: World) => w.accounts.find((a) => a.type === 'HOLDING');
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;

describe('holdingbolag', () => {
  it('grundas för 25 000 kr och bara en gång', () => {
    const r = applyAction(mk(), { type: 'foundHolding', name: 'Testinvest AB' });
    expect(r.error).toBeUndefined();
    expect(holding(r.world)!.cashSEK).toBe(25_000);
    expect(af(r.world).cashSEK).toBe(1e9 - 25_000);
    expect(holding(r.world)!.name).toBe('Testinvest AB');
    expect(applyAction(r.world, { type: 'foundHolding', name: 'Igen AB' }).error).toMatch(/redan/);
  });
  it('3:12-skatt enligt 2026 års förenklade regler', () => {
    expect(dividendTax312(322_400, 0)).toBeCloseTo(64_480, 5);
    expect(dividendTax312(500_000, 0)).toBeCloseTo(64_480 + 177_600 * 0.5, 5);
    expect(dividendTax312(100_000, 322_400)).toBeCloseTo(50_000, 5);
    const top = 90 * 80_600;
    expect(dividendTax312(100_000, top)).toBeCloseTo(30_000, 5);
  });
  it('tillskott är skattefritt och utdelning beskattas', () => {
    let w = applyAction(mk(), { type: 'foundHolding', name: 'H AB' }).world;
    w = applyAction(w, { type: 'holdingContribution', amountSEK: 1_000_000 }).world;
    expect(holding(w)!.cashSEK).toBe(1_025_000);
    const before = af(w).cashSEK;
    w = applyAction(w, { type: 'holdingDividend', amountSEK: 322_400 }).world;
    expect(af(w).cashSEK).toBeCloseTo(before + 322_400 - 64_480, 0);
    expect(applyAction(w, { type: 'holdingDividend', amountSEK: 1e12 }).error).toMatch(/kassa/);
  });
  it('kapitalplaceringsandelar beskattas, näringsbetingade andelar är skattefria', () => {
    const run = (stake: number) => {
      let w = applyAction(mk(), { type: 'foundHolding', name: 'H AB' }).world;
      w = applyAction(w, { type: 'holdingContribution', amountSEK: 9e8 }).world;
      const c = w.companies.find((x) => x.shareClasses.length === 1)!;
      const cls = c.shareClasses[0].cls;
      const target = Math.floor(totalShares(c) * stake);
      // köp upp till målet över flera dagar (likviditet), sälj sedan allt med vinst genom att höja kursen
      let bought = 0;
      for (let d = 0; d < 400 && bought < target; d++) {
        const r = applyAction(w, { type: 'order', accountId: 'p-holding', companyId: c.id, cls, qty: Math.min(target - bought, Math.floor(totalShares(c) * c.dailyLiquidity * 0.9)) });
        if (!r.error) { bought = r.world.accounts.find((a) => a.id === 'p-holding')!.positions.find((p) => p.companyId === c.id)?.qty ?? 0; w = r.world; }
        w = stepDay(w);
      }
      w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, price: x.price * 2 } : x)) };
      let left = bought;
      for (let d = 0; d < 400 && left > 0; d++) {
        const r = applyAction(w, { type: 'order', accountId: 'p-holding', companyId: c.id, cls, qty: -Math.min(left, Math.floor(totalShares(c) * c.dailyLiquidity * 0.9)) });
        if (!r.error) { w = r.world; left = w.accounts.find((a) => a.id === 'p-holding')!.positions.find((p) => p.companyId === c.id)?.qty ?? 0; }
        if (left > 0) w = stepDay(w);
      }
      return holding(w)!.taxableYTD;
    };
    expect(run(0.02)).toBeGreaterThan(0);
    expect(run(0.12)).toBeLessThan(run(0.02) * 0.6);
  }, 120000);
});
