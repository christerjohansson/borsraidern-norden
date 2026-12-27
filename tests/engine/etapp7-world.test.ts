import { describe, it, expect } from 'vitest';
import { createWorld } from '../../src/engine/world';
import { migrateWorld } from '../../src/save/migrate';
import { validateWorld } from '../../src/save/validate';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 7, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' };

describe('world v6', () => {
  it('createWorld ger version 6 med fem centralbanker och bostadsindex', () => {
    const w = createWorld(cfg);
    expect(w.version).toBe(6);
    expect(w.centralBanks).toHaveLength(5);
    expect(w.centralBanks!.find((b) => b.country === 'SE')!.name).toBe('Riksbanken');
    for (const b of w.centralBanks!) {
      expect(b.nextDecisionDay).toBeGreaterThan(0);
      expect(b.path).toHaveLength(4);
      expect(b.shadowRate).toBe(w.macro.perCountry[b.country].policyRate);
    }
    expect(w.macro.housing!.SE).toEqual({ index: 100, peak: 100 });
    expect(w.rumours).toEqual([]);
    expect(w.lawsuits).toEqual([]);
    expect(w.shortReports).toEqual([]);
  });

  it('migrerar en v5-värld dag 100 till v6 med beslutsdagar i framtiden', () => {
    const w = createWorld(cfg);
    const v5 = { ...w, version: 5, day: 100, macro: { ...w.macro, day: 100 } } as World;
    for (const k of ['centralBanks', 'rumours', 'lawsuits', 'shortReports'] as const) delete (v5 as Partial<World>)[k];
    delete (v5.macro as Partial<World['macro']>).housing;
    const m = migrateWorld(v5);
    expect(m.version).toBe(6);
    expect(m.centralBanks).toHaveLength(5);
    for (const b of m.centralBanks!) expect(b.nextDecisionDay).toBeGreaterThan(100);
    expect(m.macro.housing!.NO.index).toBe(100);
  });

  it('validate accepterar version 6', () => {
    const w = createWorld(cfg);
    expect(() => validateWorld(JSON.parse(JSON.stringify(w)))).not.toThrow();
  });
});
