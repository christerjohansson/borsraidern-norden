import { describe, it, expect } from 'vitest';
import { createWorld } from '../../src/engine/world';
import { stepHousing, housingDrawdown } from '../../src/engine/housing';
import { bankQuarter } from '../../src/engine/instruments/banks';
import { bondYield } from '../../src/engine/instruments/bonds';
import type { GameConfig, MacroState } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 4, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const withRate = (m: MacroState, r: number): MacroState => ({ ...m, perCountry: { ...m.perCountry, SE: { ...m.perCountry.SE, policyRate: r } } });
const withIndex = (m: MacroState, index: number): MacroState => ({ ...m, housing: { ...m.housing!, SE: { index, peak: 100 } } });
const run = (m0: MacroState, days: number) => { let m = m0; for (let d = 1; d <= days; d++) m = stepHousing(m, d); return m; };

describe('bostadspriser', () => {
  it('hög ränta får bostadspriserna att falla och toppen ligger kvar', () => {
    const m = run(withRate(createWorld(cfg).macro, 0.06), 252);
    expect(m.housing!.SE.index).toBeLessThan(90);
    expect(m.housing!.SE.peak).toBe(100);
    expect(housingDrawdown(m, 'SE')).toBeGreaterThan(0.1);
  });

  it('låg ränta får priserna att stiga och toppen följer med', () => {
    const m = run(withRate(createWorld(cfg).macro, 0.0), 252);
    expect(m.housing!.SE.index).toBeGreaterThan(105);
    expect(m.housing!.SE.peak).toBeCloseTo(Math.max(100, ...[m.housing!.SE.index]), 0);
    expect(housingDrawdown(m, 'SE')).toBeLessThan(0.05);
  });

  it('fall på 20 % fördubblar bankens kreditförluster på bolån', () => {
    const w = createWorld(cfg);
    const bank = w.companies.find((c) => c.country === 'SE' && c.sector === 'bank' && c.bank)!;
    const r0 = bankQuarter(bank, withIndex(w.macro, 100), 0).result;
    const r20 = bankQuarter(bank, withIndex(w.macro, 80), 0).result;
    const r30 = bankQuarter(bank, withIndex(w.macro, 70), 0).result;
    expect(r20).toBeLessThan(r0);
    expect(r0 - r20).toBeCloseTo(r20 - r30, 0);
  });

  it('spreaden på bostadsobligationer ökar vid prisfall', () => {
    const w = createWorld(cfg);
    const b = w.bonds.find((x) => x.issuer === 'BOST-SE')!;
    const y0 = bondYield(w, b);
    const y20 = bondYield({ ...w, macro: withIndex(w.macro, 80) }, b);
    expect(y20 - y0).toBeCloseTo(0.002, 6);
  });
});
