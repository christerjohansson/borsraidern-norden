import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, applyAction, HUMAN_ID } from '../../src/engine/world';
import { stepTips, onHumanTrade } from '../../src/engine/contacts';
import { CONTACTS } from '../../src/data/contacts';
import type { GameConfig, Tip, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 5, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const days = (w0: World, n: number) => { let w = w0; for (let i = 0; i < n; i++) w = stepTips({ ...w, day: w.day + 1 }); return w; };
const tip = (w: World, over: Partial<Tip>): World => {
  const c = w.companies.find((x) => x.list === 'Large')!;
  return setL(w, { tips: [{ id: 't1', contactId: 'portier', companyId: c.id, dir: 1, createdDay: w.day, horizon: 10, insider: true, truth: true, resolved: false, ...over }] });
};

describe('kontakter och tips', () => {
  it('har sju kontakter och ger ungefär ett tips i månaden', () => {
    expect(CONTACTS).toHaveLength(7);
    let w = createWorld(cfg);
    let created = 0;
    for (let i = 0; i < 252 * 4; i++) { const n = (L(w).tips).length; w = stepTips({ ...w, day: w.day + 1 }); if ((L(w).tips).length > n) created++; }
    expect(created).toBeGreaterThan(25);
    expect(created).toBeLessThan(70);
  });

  it('ett sant tips flyttar kursen i sin riktning vid horisonten, ett falskt gör inget', () => {
    const w0 = tip(createWorld(cfg), {});
    const id = L(w0).tips[0].companyId;
    const p0 = w0.companies.find((c) => c.id === id)!.price;
    const w1 = days(w0, 10);
    expect(w1.companies.find((c) => c.id === id)!.price).toBeCloseTo(p0 * 1.12, 6);
    expect(L(w1).tips[0].resolved).toBe(true);
    const w2 = days(tip(createWorld(cfg), { truth: false }), 10);
    expect(w2.companies.find((c) => c.id === id)!.price).toBe(p0);
  });

  it('köp på ett insidertips höjer tillsynsmätaren och sänker karman', () => {
    const w0 = tip(createWorld(cfg), {});
    const c = w0.companies.find((x) => x.id === L(w0).tips[0].companyId)!;
    const r = applyAction(w0, { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((s) => s.listed)!.cls, qty: 1000 });
    const me = r.world.players.find((p) => p.id === HUMAN_ID)!;
    expect(me.heat).toBe(30);
    expect(me.karma).toBe(-10);
    expect(L(r.world).tips[0].acted).toBe(true);
    // Andra köpet räknas inte igen.
    expect(onHumanTrade(r.world, c.id, 10).players.find((p) => p.id === HUMAN_ID)!.heat).toBe(30);
  });

  it('försäljning mot tipsets riktning eller vanliga tips ger ingen tillsyn', () => {
    const w0 = tip(createWorld(cfg), { insider: false });
    expect(onHumanTrade(w0, L(w0).tips[0].companyId, 100).players[0].heat).toBe(0);
    const w1 = tip(createWorld(cfg), {});
    expect(onHumanTrade(w1, L(w1).tips[0].companyId, -100).players[0].heat).toBe(0);
  });

  it('tips på ett avnoterat bolag förfaller tyst', () => {
    let w = tip(createWorld(cfg), {});
    const id = L(w).tips[0].companyId;
    w = { ...w, companies: w.companies.map((c) => (c.id === id ? { ...c, status: 'delisted' as const } : c)) };
    const p = w.companies.find((c) => c.id === id)!.price;
    w = days(w, 12);
    expect(L(w).tips[0].resolved).toBe(true);
    expect(w.companies.find((c) => c.id === id)!.price).toBe(p);
  });
});
