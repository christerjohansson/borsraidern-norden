import { describe, it, expect } from 'vitest';
import { createWorld, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { applyOutcome } from '../../src/engine/capital/startups';

const cfg = { mode: 'sandlåda' as const, seed: 81, startCapitalSEK: 1e9, aiCount: 4 as const, aiDifficulty: 'normal' as const, eventFrequency: 1, antitrust: true, playerName: 'T' };

describe('AI på kapitalmarknaden', () => {
  it('AI tecknar aktier i börsintroduktioner', () => {
    const w0 = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
    const c = w0.startups.find((s) => s.stage === 'C')!;
    let w = applyOutcome(w0, c.id, 'framgång');
    const ipo = w.ipos[0];
    let subscribed = false;
    for (let d = 0; d < 9; d++) { w = stepDay(w); subscribed ||= Object.keys(w.ipos[0].subscriptions).some((id) => id.startsWith('ai')); }
    expect(subscribed).toBe(true);
    void ipo;
  });
  it('AI investerar i startups', () => {
    let w = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
    let invested = false;
    for (let d = 0; d < 400 && !invested; d++) { w = stepDay(w); invested = w.startups.some((s) => Object.keys(s.investors).some((k) => k.startsWith('ai'))); }
    expect(invested).toBe(true);
  });
});
