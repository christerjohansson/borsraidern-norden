import { describe, it, expect } from 'vitest';
import { handleMessage, initialState } from '../../src/worker/protocol';
import type { GameConfig } from '../../src/engine/types';
import { ALL_COMPANIES } from '../../src/data/companies';
import { WEBB_DAGAR, webbBolag, webbState } from '../../src/edition';

const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'T' };

describe('webbversionen', () => {
  it('har bara bolag från Stockholmsbörsen', () => {
    const b = webbBolag(ALL_COMPANIES);
    expect(b.length).toBeGreaterThan(150);
    expect(b.every((c) => c.country === 'SE')).toBe(true);
  });
  it('varar ett spelår', () => {
    expect(WEBB_DAGAR).toBe(252);
  });
  it('tiden stannar efter ett spelår', () => {
    let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 20), 10), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'speed', daysPerMinute: 5 }).state;
    s = handleMessage(s, { t: 'tick', days: 30 }).state;
    expect(s.world?.day).toBe(10);
    expect(s.speed).toBe(0);
  });
  it('kvartalshopp stannar också vid gränsen', () => {
    let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 20), 10), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'skipQuarter' }).state;
    expect(s.world?.day).toBe(10);
  });
  it('tiden rullar inte under börsdagen efter gränsen', () => {
    let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 20), 2), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'speed', daysPerMinute: 20 }).state;
    for (let i = 0; i < 40; i++) s = handleMessage(s, { t: 'subtick', dt: 2000 }).state;
    expect(s.world?.day).toBe(2);
    expect(s.speed).toBe(0);
  });
  it('går inte att starta tiden igen efter gränsen', () => {
    let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 20), 3), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'tick', days: 5 }).state;
    const r = handleMessage(s, { t: 'speed', daysPerMinute: 5 });
    expect(r.state.speed).toBe(0);
    expect(r.out.some((o) => o.t === 'error' && /webbversionen/.test(o.message))).toBe(true);
  });
  it('fullversionen har ingen gräns', () => {
    let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 20)), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'tick', days: 30 }).state;
    expect(s.world?.day).toBe(30);
  });
  it('webbState ger Stockholmsbörsen och ett spelår', () => {
    const st = webbState(ALL_COMPANIES);
    expect(st.dayLimit).toBe(252);
    expect(st.seeds.every((c) => c.country === 'SE')).toBe(true);
  });
});

describe('startups i webbversionen', () => {
  it('blir svenska när bara svenska bolag finns', async () => {
    const { createWorld } = await import('../../src/engine/world');
    const w = createWorld(cfg, webbBolag(ALL_COMPANIES).slice(0, 20));
    expect(w.startups.length).toBeGreaterThan(0);
    expect(w.startups.every((s) => s.country === 'SE')).toBe(true);
  });
  it('är oförändrade i fullversionen', async () => {
    const { createWorld } = await import('../../src/engine/world');
    const { initStartups } = await import('../../src/engine/capital/init');
    expect(createWorld(cfg, ALL_COMPANIES).startups).toEqual(initStartups(cfg.seed));
  });
});
