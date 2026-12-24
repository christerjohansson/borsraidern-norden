import { describe, it, expect } from 'vitest';
import { rollEvents, EVENT_TEMPLATES } from '../../src/engine/events';
import { initCompany } from '../../src/engine/company';
import { createRng } from '../../src/engine/rng';
import { newAccount } from '../../src/engine/accounts';
import { seed, makeWorld } from './helpers';

function world(freq: number) {
  const a = initCompany(seed({ id: 'se-a', name: 'Alfa AB' }));
  const b = { ...initCompany(seed({ id: 'se-b', name: 'Beta AB' })), controllerId: 'p' };
  const w = makeWorld([a, b], [newAccount('pa', 'p', 'AF', 1e6)]);
  return { ...w, config: { ...w.config, eventFrequency: freq } };
}

describe('händelser', () => {
  it('har minst 60 giltiga mallar på svenska', () => {
    expect(EVENT_TEMPLATES.length).toBeGreaterThanOrEqual(60);
    for (const t of EVENT_TEMPLATES) {
      expect(t.titleSv.length).toBeGreaterThan(5);
      expect(t.bodySv.length).toBeGreaterThan(10);
      expect(['makro', 'bransch', 'bolag']).toContain(t.scope);
      expect(t.weight).toBeGreaterThan(0);
    }
  });
  it('skandaler drabbar aldrig bolag som spelaren inte kontrollerar', () => {
    const rng = createRng(9);
    const w = world(15);
    let scandals = 0;
    for (let i = 0; i < 10000; i++) {
      const { news } = rollEvents(w, rng);
      for (const n of news) {
        if (n.tone === 'negativ' && n.companyId === 'se-a') expect(n.title).not.toMatch(/Revisorn|Miljöutsläpp|Ledningen|facket/);
        if (n.companyId === 'se-b' && /Revisorn|Miljöutsläpp|Ledningen|facket/.test(n.title)) scandals++;
      }
    }
    expect(scandals).toBeGreaterThan(0);
  });
  it('är deterministisk', () => {
    const a = rollEvents(world(15), createRng(4));
    const b = rollEvents(world(15), createRng(4));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('frekvens 0 ger inga händelser', () => {
    const rng = createRng(1);
    for (let i = 0; i < 1000; i++) expect(rollEvents(world(0), rng).news).toHaveLength(0);
  });
});
