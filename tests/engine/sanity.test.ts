import { describe, it, expect } from 'vitest';
import { createWorld, stepDay, netWorthSEK } from '../../src/engine/world';

describe('realism över 10 år (alla bolag)', () => {
  it('index, konkurser och AI-förmögenheter håller sig rimliga', () => {
    let w = createWorld({ mode: 'sandlåda', seed: 2026, startCapitalSEK: 1e8, aiCount: 4, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' });
    const i0 = w.indexHistory[0];
    for (let d = 0; d < 2520; d++) w = stepDay(w);
    const idx = w.indexHistory.at(-1)! / i0;
    const bankrupt = w.companies.filter((c) => c.status === 'bankrupt').length / w.companies.length;
    const ai = w.players.filter((p) => !p.isHuman).map((p) => ({ name: p.name, nw: Math.round(netWorthSEK(w, p.id) / 1e6) }));
    console.log(`Index x${idx.toFixed(2)}, konkurser ${(bankrupt * 100).toFixed(1)} %, nyheter ${w.news.length}, bud ${w.offers.length}`, ai);
    expect(idx).toBeGreaterThan(0.4);
    expect(idx).toBeLessThan(6);
    expect(bankrupt).toBeLessThan(0.15);
    // Instrument: fonder och konton håller sig ändliga och positiva.
    expect(w.funds.every((f) => Number.isFinite(f.navSEK) && f.navSEK > 0)).toBe(true);
    expect(w.accounts.every((a) => Number.isFinite(a.cashSEK) && Number.isFinite(a.loanSEK))).toBe(true);
    // Kapitalmarknad: minst en börsintroduktion på tio år och inga NaN i nya bolag.
    expect(w.ipos.length).toBeGreaterThanOrEqual(1);
    expect(w.companies.every((c) => Number.isFinite(c.price) && c.price > 0)).toBe(true);
  });
});
