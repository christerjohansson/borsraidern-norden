import { describe, it, expect } from 'vitest';
import { initialMacro, stepMacro } from '../../src/engine/macro';
import { toSEK } from '../../src/engine/money';
import { createRng } from '../../src/engine/rng';

function run(seed: number, days: number) {
  const rng = createRng(seed);
  let m = initialMacro();
  const hist = [m];
  for (let i = 0; i < days; i++) { m = stepMacro(m, rng); hist.push(m); }
  return hist;
}

describe('makro', () => {
  it('håller sig inom rimliga gränser i 10 år', () => {
    for (const m of run(1, 2520)) {
      for (const c of Object.values(m.perCountry)) {
        expect(c.policyRate).toBeGreaterThanOrEqual(-0.01);
        expect(c.policyRate).toBeLessThanOrEqual(0.12);
        expect(c.inflation).toBeGreaterThanOrEqual(-0.03);
        expect(c.inflation).toBeLessThanOrEqual(0.15);
      }
      for (const v of Object.values(m.fx)) expect(v).toBeGreaterThan(0);
      expect(m.sentiment).toBeGreaterThanOrEqual(-1);
      expect(m.sentiment).toBeLessThanOrEqual(1);
    }
  });
  it('är deterministisk', () => {
    expect(JSON.stringify(run(5, 300).at(-1))).toBe(JSON.stringify(run(5, 300).at(-1)));
  });
  it('ger minst en lågkonjunktur på 10 år', () => {
    let streak = 0, best = 0;
    for (const m of run(1, 2520)) { streak = m.perCountry.SE.gdpGrowth < 0 ? streak + 1 : 0; best = Math.max(best, streak); }
    expect(best).toBeGreaterThanOrEqual(60);
  });
  it('räknar om valuta', () => {
    const m = initialMacro();
    expect(toSEK(1, 'SEK', m)).toBe(1);
    expect(toSEK(1, 'EUR', m)).toBeGreaterThan(9);
  });
});
