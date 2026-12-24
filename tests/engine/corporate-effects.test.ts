import { describe, it, expect } from 'vitest';
import { initCompany, stepFundamentals, quarterlyReport } from '../../src/engine/company';
import { createRng } from '../../src/engine/rng';
import type { CompanyState } from '../../src/engine/types';
import { seed, macroWith } from './helpers';

const m = macroWith(0.018);
function run(c: CompanyState, days: number, seedN = 4) {
  const rng = createRng(seedN);
  const ebitYear1: number[] = [];
  for (let d = 1; d <= days; d++) { c = stepFundamentals({ ...c }, { ...m, day: d }, rng); if (d === 252) ebitYear1.push(c.ttmEbit); }
  return { c, ebit1: ebitYear1[0] };
}
const base = () => initCompany(seed({ sector: 'medtech', revenue: 10e9, ebit: 2e9 }));

describe('bolagsstyrningens effekter', () => {
  it('halverad FoU ger högre resultat år 1 men lägre omsättning år 3', () => {
    const ref = run(base(), 756);
    const cut0 = base();
    const cut = run({ ...cut0, policy: { ...cut0.policy, rdPct: cut0.policy.rdPct / 2 } }, 756);
    expect(cut.ebit1).toBeGreaterThan(ref.ebit1);
    expect(cut.c.ttmRevenue).toBeLessThan(ref.c.ttmRevenue);
  });
  it('dubblad marknadsföring ger högre omsättning efter ett år', () => {
    const ref = run(base(), 252);
    const b = base();
    const more = run({ ...b, policy: { ...b.policy, marketingPct: b.policy.marketingPct * 2 } }, 252);
    expect(more.c.ttmRevenue).toBeGreaterThan(ref.c.ttmRevenue);
  });
  it('skicklig VD ger högre marginal', () => {
    const good = run({ ...base(), ceo: { name: 'A', skill: 1 } }, 252);
    const bad = run({ ...base(), ceo: { name: 'B', skill: -1 } }, 252);
    expect(good.c.ttmEbit / good.c.ttmRevenue).toBeGreaterThan(bad.c.ttmEbit / bad.c.ttmRevenue);
  });
  it('omstrukturering höjer marginalen när den börjar verka', () => {
    const ref = run(base(), 400);
    const r = run({ ...base(), restructuring: { marginGain: 0.04, startsDay: 126 } }, 400);
    expect(r.c.ttmEbit / r.c.ttmRevenue).toBeGreaterThan(ref.c.ttmEbit / ref.c.ttmRevenue + 0.01);
  });
  it('utdelningen följer utdelningsandelen', () => {
    const c = base();
    const low = quarterlyReport({ ...c, policy: { ...c.policy, payoutRatio: 0.2 } }, m);
    const high = quarterlyReport({ ...c, policy: { ...c.policy, payoutRatio: 0.8 } }, m);
    expect(high.dividendPerShare).toBeCloseTo(low.dividendPerShare * 4, 5);
  });
});
