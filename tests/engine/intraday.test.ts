import { describe, it, expect } from 'vitest';
import { createWorld, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { startDay, advanceIntraday, finishDay, clockLabel } from '../../src/engine/intraday';

const cfg = { mode: 'sandlåda' as const, seed: 31, startCapitalSEK: 1e8, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 1, antitrust: true, playerName: 'T' };
const w0 = createWorld(cfg, ALL_COMPANIES.slice(0, 60));

describe('intradag', () => {
  it('dagen börjar på gårdagens stängning och slutar på dagens', () => {
    const closes = stepDay(w0).companies.map((c) => c.price);
    const s = startDay(w0);
    expect(s.day).toBe(w0.day + 1);
    expect(s.companies.map((c) => c.price)).toEqual(w0.companies.map((c) => c.price));
    const end = advanceIntraday(s, 1);
    expect(end.companies.map((c) => c.price)).toEqual(closes);
    expect(finishDay(advanceIntraday(s, 0.4)).companies.map((c) => c.price)).toEqual(closes);
    expect(finishDay(s).intraday).toBeUndefined();
  });
  it('kurserna rör sig under dagen, är positiva och deterministiska', () => {
    const s = startDay(w0);
    let a = s, b = s, moved = 0;
    for (let i = 1; i < 240; i++) {
      a = advanceIntraday(a, 1 / 240); b = advanceIntraday(b, 1 / 240);
      for (const c of a.companies) expect(c.price > 0 && Number.isFinite(c.price)).toBe(true);
    }
    expect(a.companies.map((c) => c.price)).toEqual(b.companies.map((c) => c.price));
    const mid = advanceIntraday(s, 0.5);
    for (const c of mid.companies) {
      const from = s.intraday!.from[c.id], to = s.intraday!.to[c.id];
      if (Math.abs(c.price - (from + to) / 2) > 1e-9) moved++;
    }
    expect(moved).toBeGreaterThan(30);
  });
  it('klockan går från 09:00 till 17:30', () => {
    expect(clockLabel(0)).toBe('09:00');
    expect(clockLabel(0.5)).toBe('13:15');
    expect(clockLabel(1)).toBe('17:30');
  });
});
