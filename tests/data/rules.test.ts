import { describe, it, expect } from 'vitest';
import { RULES, SE_PERSONAL_TAX, iskTax } from '../../src/data/rules';

describe('regler', () => {
  it('budpliktsgränser per land', () => {
    expect(RULES.SE.mandatoryBidThresholds).toEqual([0.3]);
    expect(RULES.FI.mandatoryBidThresholds).toEqual([0.3, 0.5]);
    expect(RULES.DK.mandatoryBidThresholds).toEqual([1 / 3]);
    expect(RULES.NO.mandatoryBidThresholds).toEqual([1 / 3, 0.4, 0.5]);
    expect(RULES.IS.mandatoryBidThresholds).toEqual([0.3]);
  });
  it('tvångsinlösen över 90 % i alla länder', () => {
    for (const c of ['SE', 'FI', 'DK', 'NO', 'IS'] as const) expect(RULES[c].squeezeOutThreshold).toBe(0.9);
  });
  it('flaggningsgränser Sverige', () => {
    expect(RULES.SE.flagThresholds).toEqual([0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.5, 2 / 3, 0.9]);
  });
  it('bolagsskatt', () => {
    expect(RULES.SE.corporateTax).toBe(0.206);
    expect(RULES.FI.corporateTax).toBe(0.2);
    expect(RULES.DK.corporateTax).toBe(0.22);
    expect(RULES.NO.corporateTax).toBe(0.22);
    expect(RULES.IS.corporateTax).toBe(0.2);
  });
  it('blankningsrapport 0,5 %', () => expect(RULES.SE.shortReportThreshold).toBe(0.005));
  it('ISK-skatt 2026 på 400 000 kr är 1 065 kr', () => {
    expect(SE_PERSONAL_TAX.capitalGains).toBe(0.3);
    expect(iskTax(400_000, 0.0255)).toBeCloseTo(1065, 0);
    expect(iskTax(250_000, 0.0255)).toBe(0);
  });
  it('varje land har källa och datum', () => {
    for (const r of Object.values(RULES)) { expect(r.source.length).toBeGreaterThan(5); expect(r.asOf).toMatch(/^\d{4}-\d{2}/); }
  });
});
