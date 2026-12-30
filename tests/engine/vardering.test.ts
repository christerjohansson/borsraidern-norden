import { describe, it, expect } from 'vitest';
import { dcfValue, defaultAssumptions, TERMINAL_GROWTH } from '../../src/engine/valuation';
import { createWorld } from '../../src/engine/world';

const base = { revenue: 1000, margin: 0.1, taxRate: 0.206, netDebt: 200, shares: 100, growth: 0.05, requiredReturn: 0.08, reinvestment: 0.3 };

describe('värderingsverktyget', () => {
  it('ger fem prognosår och ett värde per aktie', () => {
    const v = dcfValue(base);
    expect(v.years).toHaveLength(5);
    expect(v.years[0].revenue).toBeCloseTo(1050, 6);
    expect(v.years[4].revenue).toBeCloseTo(1000 * 1.05 ** 5, 6);
    const fcf1 = 1050 * 0.1 * (1 - 0.206) * (1 - 0.3);
    expect(v.years[0].fcf).toBeCloseTo(fcf1, 6);
    const pv = v.years.reduce((s, y, i) => s + y.fcf / 1.08 ** (i + 1), 0);
    const tv = (v.years[4].fcf * (1 + TERMINAL_GROWTH)) / (0.08 - TERMINAL_GROWTH) / 1.08 ** 5;
    expect(v.perShare).toBeCloseTo((pv + tv - 200) / 100, 6);
  });
  it('högre tillväxt och marginal höjer värdet, högre avkastningskrav sänker det', () => {
    const v0 = dcfValue(base).perShare;
    expect(dcfValue({ ...base, growth: 0.1 }).perShare).toBeGreaterThan(v0);
    expect(dcfValue({ ...base, margin: 0.15 }).perShare).toBeGreaterThan(v0);
    expect(dcfValue({ ...base, requiredReturn: 0.12 }).perShare).toBeLessThan(v0);
  });
  it('ett avkastningskrav nära den långsiktiga tillväxten ger inget orimligt värde', () => {
    expect(Number.isFinite(dcfValue({ ...base, requiredReturn: TERMINAL_GROWTH }).perShare)).toBe(true);
    expect(dcfValue({ ...base, revenue: 0 }).perShare).toBeLessThanOrEqual(0);
  });
  it('startvärdena kommer från bolagets siffror', () => {
    const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e6, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'T' });
    const c = w.companies.find((x) => x.status === 'listed' && x.ttmRevenue > 0)!;
    const a = defaultAssumptions(c, w.macro);
    expect(a.revenue).toBe(c.ttmRevenue);
    expect(a.margin).toBeCloseTo(c.ttmEbit / c.ttmRevenue, 6);
    expect(a.requiredReturn).toBeGreaterThan(w.macro.perCountry[c.country].policyRate);
  });
});
