import { describe, it, expect } from 'vitest';
import { initCompany } from '../../src/engine/company';
import { controllersOf, ultimateOwner, RD_DECAY, BRAND_DECAY } from '../../src/engine/group';
import { SECTOR_BY_ID } from '../../src/data/sectors';
import { newAccount } from '../../src/engine/accounts';
import { seed, makeWorld } from './helpers';

describe('datamodell för bolagsstyrning', () => {
  it('initCompany ger branschnormal policy och jämviktsstockar', () => {
    const c = initCompany(seed({ sector: 'lakemedel' }));
    const s = SECTOR_BY_ID.lakemedel;
    expect(c.policy.rdPct).toBe(s.baseRd);
    expect(c.policy.marketingPct).toBe(s.baseMarketing);
    expect(c.policy.autopilot).toBe(false);
    expect(c.rdStock).toBeCloseTo((s.baseRd * c.revenue) / RD_DECAY, 0);
    expect(c.brandStock).toBeCloseTo((s.baseMarketing * c.revenue) / BRAND_DECAY, 0);
    expect(c.policy.payoutRatio).toBeGreaterThanOrEqual(0);
    expect(c.policy.payoutRatio).toBeLessThanOrEqual(1);
    expect(c.ceo.skill).toBe(0);
    expect(c.investAccountId).toBeNull();
  });
  it('kontroll löses upp genom kedjor', () => {
    const a = { ...initCompany(seed({ id: 'se-a' })), controllerId: 'p' };
    const b = { ...initCompany(seed({ id: 'se-b' })), controllerId: 'company:se-a' };
    const c = initCompany(seed({ id: 'se-c' }));
    const w = makeWorld([a, b, c], [newAccount('pa', 'p', 'AF', 0)]);
    const ctrl = controllersOf(w);
    expect(ctrl['se-a']).toBe('p');
    expect(ctrl['se-b']).toBe('p');
    expect(ctrl['se-c']).toBeUndefined();
    expect(ultimateOwner(w, 'company:se-b')).toBe('p');
    expect(ultimateOwner(w, 'p')).toBe('p');
    expect(ultimateOwner(w, 'company:se-c')).toBe('company:se-c');
  });
  it('nya konton har taxableYTD', () => {
    expect(newAccount('x', 'p', 'HOLDING', 0).taxableYTD).toBe(0);
  });
});
