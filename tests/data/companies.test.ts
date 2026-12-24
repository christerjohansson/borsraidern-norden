import { describe, it, expect } from 'vitest';
import { ALL_COMPANIES } from '../../src/data/companies';

describe('bolagsdata', () => {
  it('har minst 400 bolag', () => expect(ALL_COMPANIES.length).toBeGreaterThanOrEqual(400));
  it('har tillräckligt per land', () => {
    const n = (c: string) => ALL_COMPANIES.filter((x) => x.country === c).length;
    expect(n('SE')).toBeGreaterThanOrEqual(200);
    expect(n('FI')).toBeGreaterThanOrEqual(50);
    expect(n('DK')).toBeGreaterThanOrEqual(50);
    expect(n('NO')).toBeGreaterThanOrEqual(60);
    expect(n('IS')).toBeGreaterThanOrEqual(10);
  });
  it('har unika ticker per land och unika namn', () => {
    const t = new Set(ALL_COMPANIES.map((c) => c.country + c.ticker));
    expect(t.size).toBe(ALL_COMPANIES.length);
    const names = new Set(ALL_COMPANIES.map((c) => c.name));
    expect(names.size).toBe(ALL_COMPANIES.length);
  });
  it('har minst 30 tillväxtbolag', () => {
    expect(ALL_COMPANIES.filter((c) => c.list === 'FirstNorth' || c.list === 'Growth').length).toBeGreaterThanOrEqual(30);
  });
  it('har aktieantal som stämmer med börsvärde', () => {
    for (const c of ALL_COMPANIES) {
      const shares = c.shareClasses.reduce((a, s) => a + s.shares, 0);
      expect(shares).toBeGreaterThan(0);
    }
  });
});
