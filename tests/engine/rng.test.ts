import { describe, it, expect } from 'vitest';
import { createRng, restoreRng } from '../../src/engine/rng';

describe('rng', () => {
  it('är deterministisk', () => {
    const a = createRng(42), b = createRng(42);
    for (let i = 0; i < 1000; i++) expect(a.next()).toBe(b.next());
  });
  it('kan återställas från state', () => {
    const r = createRng(7);
    for (let i = 0; i < 10; i++) r.next();
    const s = restoreRng(r.state());
    for (let i = 0; i < 100; i++) expect(s.next()).toBe(r.next());
  });
  it('normal() har medel ~0 och std ~1', () => {
    const r = createRng(1);
    const xs = Array.from({ length: 10000 }, () => r.normal());
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(sd).toBeGreaterThan(0.95);
    expect(sd).toBeLessThan(1.05);
  });
  it('int() håller sig inom gränser', () => {
    const r = createRng(3);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(1, 6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});
