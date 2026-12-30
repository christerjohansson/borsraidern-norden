import { describe, it, expect } from 'vitest';
import caps from '../../src/media/norden-huvudstader.json';

describe('Nordenkartans huvudstäder', () => {
  it('har alla fem länder inom bilden', () => {
    expect(Object.keys(caps).sort()).toEqual(['DK', 'FI', 'IS', 'NO', 'SE']);
    for (const c of Object.values(caps)) {
      expect(c.x).toBeGreaterThan(0); expect(c.x).toBeLessThan(100);
      expect(c.y).toBeGreaterThan(0); expect(c.y).toBeLessThan(100);
    }
  });
  it('ligger geografiskt rätt i förhållande till varandra', () => {
    expect(caps.SE.x).toBeGreaterThan(caps.NO.x);
    expect(caps.FI.x).toBeGreaterThan(caps.SE.x);
    expect(Math.min(...Object.values(caps).map((c) => c.x))).toBe(caps.IS.x);
    expect(Math.max(...Object.values(caps).map((c) => c.y))).toBe(caps.DK.y);
  });
});
