import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld } from '../../src/engine/world';
import { CHAINS, startChain, stepChains } from '../../src/engine/chains';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 11, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' };
const days = (w0: World, n: number) => { let w = w0; for (let i = 0; i < n; i++) w = stepChains({ ...w, day: w.day + 1 }); return w; };

describe('händelsekedjor', () => {
  it('har sju kedjor som bara drabbar påhittade bolag', () => {
    const w = createWorld(cfg);
    expect(CHAINS).toHaveLength(7);
    for (const d of CHAINS) {
      for (const id of d.companies) expect(w.companies.find((c) => c.id === id)?.fictional).toBe(true);
      for (const s of d.steps) for (const id of Object.keys(s.effect?.companies ?? {})) expect(id.startsWith('fx-')).toBe(true);
      expect(d.questions).toHaveLength(3);
    }
  });

  it('kör alla steg, skriver nyheter med kedja och bild, och påverkar bolaget', () => {
    let w = createWorld(cfg);
    const before = w.companies.find((c) => c.id === 'fx-kron')!.price;
    w = startChain(w, 'tandsticksimperiet');
    expect(w.news.at(-1)?.chainId).toBe('tandsticksimperiet');
    w = days(w, 400);
    const st = w.chains!.find((c) => c.id === 'tandsticksimperiet')!;
    expect(st.done).toBe(true);
    const news = w.news.filter((n) => n.chainId === 'tandsticksimperiet');
    expect(news).toHaveLength(6);
    expect(news.every((n) => n.image)).toBe(true);
    expect(w.companies.find((c) => c.id === 'fx-kron')!.price).toBeLessThan(before * 0.3);
    expect(L(w).reflections).toHaveLength(1);
  });

  it('startar inte samma kedja två gånger och har högst en aktiv', () => {
    let w = startChain(createWorld(cfg), 'itbubblan');
    w = startChain(w, 'itbubblan');
    expect(w.chains!.filter((c) => c.id === 'itbubblan')).toHaveLength(1);
    w = days(w, 20);
    expect(w.chains!.filter((c) => !c.done)).toHaveLength(1);
  });

  it('hoppar över bolagseffekter för ett avnoterat bolag', () => {
    let w = createWorld(cfg);
    w = { ...w, companies: w.companies.map((c) => (c.id === 'fx-kvarn' ? { ...c, status: 'delisted' as const } : c)) };
    const p = w.companies.find((c) => c.id === 'fx-kvarn')!.price;
    w = days(startChain(w, 'rantechocken'), 300);
    expect(w.companies.find((c) => c.id === 'fx-kvarn')!.price).toBe(p);
    expect(w.chains![0].done).toBe(true);
  });

  it('är deterministisk och ger några kedjor under 30 år', () => {
    const a = days(createWorld(cfg), 252 * 30);
    const b = days(createWorld(cfg), 252 * 30);
    expect(a.chains!.map((c) => `${c.id}@${c.startDay}`)).toEqual(b.chains!.map((c) => `${c.id}@${c.startDay}`));
    expect(a.chains!.length).toBeGreaterThanOrEqual(3);
    expect(new Set(a.chains!.map((c) => c.id)).size).toBe(a.chains!.length);
  });
});
