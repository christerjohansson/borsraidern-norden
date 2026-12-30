import { describe, it, expect } from 'vitest';
import { leverageMargin, interestRate, LOAN_MARGIN, LEVERAGE_NEWS } from '../../src/engine/rates';
import { checkLeverageNews } from '../../src/engine/rates';
import { initCompany } from '../../src/engine/company';
import { seed, macroWith, makeWorld } from './helpers';
import type { CompanyState } from '../../src/engine/types';

const base = (): CompanyState => initCompany(seed());
const withDebt = (lev: number): CompanyState => { const c = base(); return { ...c, cash: 0, debt: lev * c.ttmEbit }; };

describe('räntan stiger med skulden', () => {
  it('ingen extra marginal upp till tre gånger rörelseresultatet', () => {
    expect(leverageMargin(withDebt(2))).toBe(0);
    expect(leverageMargin(withDebt(3))).toBe(0);
  });
  it('en procentenhet per gång över tre, högst sex', () => {
    expect(leverageMargin(withDebt(5))).toBeCloseTo(0.02, 10);
    expect(leverageMargin(withDebt(12))).toBeCloseTo(0.06, 10);
  });
  it('förlust och skuld ger ett påslag på fyra procentenheter', () => {
    const c = { ...withDebt(2), ttmEbit: -1e8 };
    expect(leverageMargin(c)).toBeCloseTo(0.04, 10);
  });
  it('räntan räknar med marginalen', () => {
    const m = macroWith(0.02, 0.03);
    expect(interestRate(withDebt(5), m)).toBeCloseTo(0.03 + LOAN_MARGIN + 0.02, 10);
  });
  it('ett LBO-bolag med tung skuld betalar mer och tjänar mindre', () => {
    const m = macroWith(0.02, 0.03);
    const light = withDebt(1), heavy = withDebt(7);
    expect(heavy.debt * interestRate(heavy, m)).toBeGreaterThan(7 * light.debt * interestRate(light, m));
  });
  it('Börsposten skriver en gång när marginalen passerar tre procentenheter', () => {
    const c = { ...withDebt(7), status: 'listed' as const, controllerId: 'ai1' };
    let w = makeWorld([c], []);
    w = checkLeverageNews(w);
    expect(w.news.at(-1)!.title).toBe(`Skulderna tynger ${c.name}`);
    expect(w.companies[0].leverageWarned).toBe(true);
    expect(checkLeverageNews(w).news.length).toBe(w.news.length);
    expect(LEVERAGE_NEWS).toBe(0.03);
  });
  it('bolag som ingen styr flaggas utan artikel', () => {
    const c = { ...withDebt(7), status: 'listed' as const, controllerId: null };
    const w = checkLeverageNews(makeWorld([c], []));
    expect(w.news.length).toBe(0);
    expect(w.companies[0].leverageWarned).toBe(true);
  });
});
