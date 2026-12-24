import { describe, it, expect } from 'vitest';
import { createWorld, stepDay, applyAction } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { expiries, strikes, optionKey } from '../../src/engine/instruments/options';

describe('AI och nyheter för instrument', () => {
  it('minst en AI handlar optioner inom ett år', () => {
    let w = createWorld({ mode: 'sandlåda', seed: 77, startCapitalSEK: 1e8, aiCount: 4, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'T' }, ALL_COMPANIES);
    let seen = false;
    for (let d = 0; d < 252 && !seen; d++) {
      w = stepDay(w);
      seen = w.accounts.some((a) => a.ownerId.startsWith('ai') && a.derivs.some((p) => p.kind === 'option'));
    }
    expect(seen).toBe(true);
  });
  it('stor optionsaffär blir en nyhet', () => {
    const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e10, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES);
    const c = w.companies.find((x) => x.id === 'se-volv')!;
    const r = applyAction(w, { type: 'deriv', accountId: 'p-af', key: optionKey(c.id, true, strikes(c.price)[6], expiries(0)[1]), qty: 20000 });
    expect(r.error).toBeUndefined();
    expect(r.world.news.at(-1)!.title).toMatch(/optionsaffär/i);
  });
});
