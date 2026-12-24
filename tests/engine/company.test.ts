import { describe, it, expect } from 'vitest';
import { initCompany, stepFundamentals, quarterlyReport, applyQuarter, totalShares } from '../../src/engine/company';
import { createRng } from '../../src/engine/rng';
import { RULES } from '../../src/data/rules';
import { seed, macroWith } from './helpers';

function revenueAfterYear(sector: 'fordon' | 'livsmedel', gdp: number) {
  const rng = createRng(3);
  let c = initCompany(seed({ sector }));
  const m = macroWith(gdp);
  for (let i = 0; i < 252; i++) c = stepFundamentals(c, m, rng);
  return c.ttmRevenue;
}

describe('bolag', () => {
  it('initierar kurs från börsvärde', () => {
    const c = initCompany(seed());
    expect(totalShares(c)).toBe(100_000_000);
    expect(c.price).toBeCloseTo(100, 5);
    expect(c.status).toBe('listed');
  });
  it('cykliska bolag påverkas mer av konjunkturen än defensiva', () => {
    const cyc = revenueAfterYear('fordon', 0.05) / revenueAfterYear('fordon', -0.03);
    const def = revenueAfterYear('livsmedel', 0.05) / revenueAfterYear('livsmedel', -0.03);
    expect(cyc).toBeGreaterThan(1.15);
    expect(def).toBeLessThan(1.08);
  });
  it('räntekostnad och skatt i kvartalsrapporten', () => {
    const c = initCompany(seed());
    const m = macroWith(0.02, 0.03);
    const r = quarterlyReport(c, m);
    const interest = c.debt * (0.03 + 0.02) / 4;
    const pretax = c.ttmEbit / 4 - interest;
    expect(r.netIncome).toBeCloseTo(pretax * (1 - RULES.SE.corporateTax), 0);
  });
  it('går i konkurs efter två kvartal med negativt eget kapital och kassa', () => {
    let c = { ...initCompany(seed()), equity: -1e9, cash: -1e8 };
    const m = macroWith(0.02);
    c = applyQuarter(c, m, 63).company;
    expect(c.status).toBe('listed');
    c = applyQuarter(c, m, 126).company;
    expect(c.status).toBe('bankrupt');
  });
  it('likviditet: Large > Small > First North', () => {
    const l = initCompany(seed({ list: 'Large' })).dailyLiquidity;
    const s = initCompany(seed({ list: 'Small' })).dailyLiquidity;
    const f = initCompany(seed({ list: 'FirstNorth' })).dailyLiquidity;
    expect(l).toBeGreaterThan(s);
    expect(s).toBeGreaterThan(f);
  });
});
