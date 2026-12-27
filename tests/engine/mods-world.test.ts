import { describe, it, expect } from 'vitest';
import { handleMessage, initialState } from '../../src/worker/protocol';
import { stepDay } from '../../src/engine/world';
import example from '../../docs/moddar/exempel-modd.json';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' };
const start = (extra: Record<string, unknown>) => handleMessage(initialState(), { t: 'new', cfg, ...extra } as never);
const worldOf = (r: ReturnType<typeof start>) => r.state.world as World;

describe('modd vid nytt spel', () => {
  it('moddens bolag läggs till bland de riktiga, märkta som påhittade', () => {
    const r = start({ mod: example });
    expect(r.out[0].t).toBe('snapshot');
    const w = worldOf(r);
    const mods = w.companies.filter((c) => c.id.startsWith('mod-'));
    expect(mods).toHaveLength(5);
    expect(mods.every((c) => c.fictional && c.dataQuality === 'fiktiv')).toBe(true);
    expect(w.companies.length).toBeGreaterThan(400);
    expect(w.config.mod).toMatchObject({ name: 'Västkustens bolag', only: false });
    expect(w.config.mod!.hash).toMatch(/^[0-9A-Z]{8}$/);
    expect(w.modFile?.companies).toHaveLength(5);
    // Fastighetsbolaget i modden får en fastighetsbok.
    expect(w.companies.find((c) => c.id === 'mod-kust-fastighet')!.property).toBeDefined();
  });

  it('bara moddens bolag ger en fungerande marknad med index', () => {
    const r = start({ mod: example, cfg: { ...cfg, mod: { name: 'x', hash: 'x', only: true } } });
    let w = worldOf(r);
    expect(w.companies.every((c) => c.id.startsWith('mod-'))).toBe(true);
    expect(w.config.mod!.only).toBe(true);
    for (let i = 0; i < 70; i++) w = stepDay(w);
    expect(w.indexHistory.length).toBeGreaterThan(60);
    expect(Number.isFinite(w.indexHistory.at(-1)!)).toBe(true);
  });

  it('protokollet kontrollerar modden själv och nekar en ogiltig', () => {
    const bad = { ...example, companies: [{ ...example.companies[0], marketCap: -1 }] };
    const r = start({ mod: bad });
    expect(r.out[0].t).toBe('error');
    expect((r.out[0] as { message: string }).message).toMatch(/börsvärde/);
    expect(r.state.world).toBeNull();
  });

  it('cfg.mod från klienten utan modd ignoreras', () => {
    const w = worldOf(start({ cfg: { ...cfg, mod: { name: 'falsk', hash: 'AAAAAAAA', only: true } } }));
    expect(w.config.mod).toBeUndefined();
    expect(w.companies.length).toBeGreaterThan(400);
  });
});
