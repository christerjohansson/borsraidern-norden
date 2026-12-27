import { describe, it, expect } from 'vitest';
import { createWorld } from '../../src/engine/world';
import { migrateWorld } from '../../src/save/migrate';
import { validateWorld } from '../../src/save/validate';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 41, startCapitalSEK: 1e8, aiCount: 2 as const, aiDifficulty: 'normal' as const, eventFrequency: 1, antitrust: true, playerName: 'T' };

describe('datamodell version 4', () => {
  const w = createWorld(cfg, ALL_COMPANIES);
  it('ny värld har version 4, startups, karma och tomma köer', () => {
    expect(w.version).toBe(6);
    expect(w.startups.length).toBeGreaterThanOrEqual(18);
    expect(new Set(w.startups.map((s) => s.sector)).size).toBeGreaterThan(4);
    expect(new Set(w.startups.map((s) => s.country)).size).toBeGreaterThan(2);
    expect(new Set(w.startups.map((s) => s.name)).size).toBe(w.startups.length);
    expect(w.startups.every((s) => s.status === 'aktiv' && s.valuationSEK > 0 && s.sharesOutstanding > 0)).toBe(true);
    expect(w.players.every((p) => p.karma === 0)).toBe(true);
    expect(w.ipos).toEqual([]); expect(w.antitrustCases).toEqual([]); expect(w.dilemmas).toEqual([]);
    expect(w.macro.crypto.btc).toBeGreaterThan(0); expect(w.macro.crypto.eth).toBeGreaterThan(0);
  });
  it('samma frö ger samma startups', () => {
    expect(createWorld(cfg, ALL_COMPANIES).startups).toEqual(w.startups);
  });
  it('migrerar version 3 till 4 utan att tappa konton och instrument', () => {
    const v3 = structuredClone(w) as World;
    v3.version = 3 as never;
    for (const k of ['startups', 'ipos', 'antitrustCases', 'dilemmas'] as const) delete (v3 as Partial<World>)[k];
    v3.players = v3.players.map(({ karma: _k, ...p }) => p as never);
    delete (v3.macro as Partial<World['macro']>).crypto;
    v3.accounts[0].derivs = [{ key: 'FND:fnd-norden', kind: 'fund', qty: 5, avgCost: 100 }];
    const m = migrateWorld(v3);
    expect(m.version).toBe(6);
    expect(m.accounts[0].derivs).toHaveLength(1);
    expect(m.startups.length).toBeGreaterThan(0);
    expect(m.players.every((p) => p.karma === 0)).toBe(true);
    expect(m.macro.crypto.btc).toBeGreaterThan(0);
  });
  it('validering avvisar trasiga startups', () => {
    const bad = structuredClone(w); (bad as { startups: unknown }).startups = 'x';
    expect(() => validateWorld(bad)).toThrow();
  });
});

describe('startups vid start', () => {
  it('några startups tar in pengar redan från början', () => {
    const w = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
    expect(w.startups.filter((s) => s.round && s.round.closeDay > w.day).length).toBeGreaterThanOrEqual(4);
  });
});
