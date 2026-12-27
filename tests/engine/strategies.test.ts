import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { strategyLegs, payoffAtExpiry, STRATEGIES } from '../../src/engine/instruments/strategies';
import { expiries, optionUnderlyings, parseOptionKey, underlyingData, strikes } from '../../src/engine/instruments/options';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 19, startCapitalSEK: 1e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const acc = (w: World, id = 'p-af') => w.accounts.find((a) => a.id === id)!;
const company = (w: World) => optionUnderlyings(w).find((u) => u !== 'IDX')!;

describe('optionsstrategier', () => {
  it('det finns åtta strategier', () => {
    expect(STRATEGIES.map((s) => s.kind)).toEqual(['kopspread', 'saljspread', 'straddle', 'strangle', 'butterfly', 'condor', 'tackt-kop', 'skyddande-salj']);
  });

  it('butterfly ger fyra kontrakt i tre lösenpriser', () => {
    const w = createWorld(cfg);
    const u = company(w);
    const legs = strategyLegs(w, u, 'butterfly', expiries(w.day)[0], 1);
    if ('error' in legs) throw new Error(legs.error);
    expect(legs).toHaveLength(3);
    expect(legs.reduce((s, l) => s + Math.abs(l.qty), 0)).toBe(4);
    const ks = legs.map((l) => parseOptionKey(l.key)!.strike);
    const st = strikes(underlyingData(w, u)!.S);
    expect(ks.sort((a, b) => a - b)).toEqual([st[3], st[4], st[5]]);
  });

  it('köpspreadens utfall är begränsat uppåt och nedåt', () => {
    const w = createWorld(cfg);
    const u = company(w);
    const legs = strategyLegs(w, u, 'kopspread', expiries(w.day)[0], 2);
    if ('error' in legs) throw new Error(legs.error);
    const [lo, hi] = legs.map((l) => parseOptionKey(l.key)!.strike).sort((a, b) => a - b);
    expect(payoffAtExpiry(legs, lo * 0.5)).toBe(0);
    expect(payoffAtExpiry(legs, hi * 3)).toBeCloseTo(2 * 100 * (hi - lo), 6);
    expect(payoffAtExpiry(legs, hi * 3, 500)).toBeCloseTo(2 * 100 * (hi - lo) - 500, 6);
  });

  it('strategin läggs med alla ben i samma affär', () => {
    const w = createWorld(cfg);
    const u = company(w);
    const r = applyAction(w, { type: 'strategy', accountId: 'p-af', underlying: u, kind: 'straddle', expiryDay: expiries(w.day)[0], qty: 3 });
    expect(r.error).toBeUndefined();
    expect(acc(r.world).derivs.filter((d) => d.kind === 'option')).toHaveLength(2);
    expect(acc(r.world).cashSEK).toBeLessThan(acc(w).cashSEK);
  });

  it('ett misslyckat sista ben lämnar kontot orört', () => {
    const w0 = createWorld(cfg);
    const w = { ...w0, accounts: w0.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: 1e8 } : a)) };
    const u = company(w);
    const r = applyAction(w, { type: 'strategy', accountId: 'p-isk', underlying: u, kind: 'butterfly', expiryDay: expiries(w.day)[0], qty: 1 });
    expect(r.error).toMatch(/^Ben 3: /);
    expect(acc(r.world, 'p-isk')).toEqual(acc(w, 'p-isk'));
    expect(r.world).toBe(w);
  });

  it('täckt köpoption kräver aktier', () => {
    const w = createWorld(cfg);
    const u = company(w);
    const ex = expiries(w.day)[0];
    expect(applyAction(w, { type: 'strategy', accountId: 'p-af', underlying: u, kind: 'tackt-kop', expiryDay: ex, qty: 1 }).error).toMatch(/kräver 100 aktier/);
    const c = w.companies.find((x) => x.id === u)!;
    const own = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [{ companyId: u, cls: c.shareClasses[0].cls, qty: 100, avgCost: c.price }] } : a)) };
    expect(applyAction(own, { type: 'strategy', accountId: 'p-af', underlying: u, kind: 'tackt-kop', expiryDay: ex, qty: 1 }).error).toBeUndefined();
  });

  it('okänd serie ger fel', () => {
    const w = createWorld(cfg);
    expect(strategyLegs(w, 'finns-inte', 'straddle', expiries(w.day)[0], 1)).toEqual({ error: 'Det finns inga optioner på det underliggande.' });
  });
});
