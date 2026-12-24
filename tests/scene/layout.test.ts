import { describe, it, expect } from 'vitest';
import { towerHeight, layoutCity } from '../../src/scene/layout';
import { ALL_COMPANIES } from '../../src/data/companies';
import { initialMacro } from '../../src/engine/macro';
import { toSEK } from '../../src/engine/money';

const m = initialMacro();
const input = ALL_COMPANIES.map((c) => ({ id: c.id, country: c.country, sector: c.sector, list: c.list, marketCapSEK: toSEK(c.marketCap, c.currency, m) }));

describe('3D-layout', () => {
  it('tornhöjd växer med börsvärde och håller sig inom 1–120', () => {
    let prev = 0;
    for (const v of [1e5, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e14]) {
      const h = towerHeight(v);
      expect(h).toBeGreaterThanOrEqual(1);
      expect(h).toBeLessThanOrEqual(120);
      expect(h).toBeGreaterThanOrEqual(prev);
      prev = h;
    }
  });
  it('inga torn överlappar', () => {
    const l = layoutCity(input);
    expect(l).toHaveLength(input.length);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j];
      const overlap = Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.w + b.w) / 2;
      expect(overlap).toBe(false);
    }
  });
  it('är deterministisk', () => {
    expect(JSON.stringify(layoutCity(input))).toBe(JSON.stringify(layoutCity(input)));
  });
});
