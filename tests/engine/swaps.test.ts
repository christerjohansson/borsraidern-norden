import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { swapKey, parseSwapKey, currentSwapKey, swapValueSEK, settleSwaps, SWAP_NOTIONAL } from '../../src/engine/instruments/swaps';
import { derivMarginSEK, derivMarketValueSEK } from '../../src/engine/instruments/trading';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 13, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const acc = (w: World, id = 'p-af') => w.accounts.find((a) => a.id === id)!;
const shiftRates = (w: World, d: number): World => ({
  ...w,
  macro: { ...w.macro, perCountry: { ...w.macro.perCountry, SE: { ...w.macro.perCountry.SE, policyRate: w.macro.perCountry.SE.policyRate + d } } },
  centralBanks: w.centralBanks!.map((b) => (b.country === 'SE' ? { ...b, path: b.path.map((r) => r + d) } : b)),
});

describe('ränteswappar', () => {
  it('nyckeln kan tolkas tillbaka', () => {
    const k = swapKey('SE', 5, 0.0285, 120);
    expect(k).toBe('SWP:SE:5:0.0285:120');
    expect(parseSwapKey(k)).toEqual({ country: 'SE', years: 5, fixed: 0.0285, startDay: 120 });
    expect(parseSwapKey('OPT:x')).toBeNull();
  });

  it('en ny swap kostar inget att ingå och har värdet noll', () => {
    const w = createWorld(cfg);
    const key = currentSwapKey(w, 'SE', 5);
    expect(Math.abs(swapValueSEK(w, key))).toBeLessThan(SWAP_NOTIONAL * 0.0005);
    const r = applyAction(w, { type: 'deriv', accountId: 'p-af', key, qty: 10 });
    expect(r.error).toBeUndefined();
    expect(acc(r.world).cashSEK).toBeCloseTo(acc(w).cashSEK, 6);
    expect(acc(r.world).derivs.find((d) => d.key === key)!.kind).toBe('swap');
  });

  it('en räntehöjning ger positivt värde för den som betalar fast', () => {
    const w = createWorld(cfg);
    const key = currentSwapKey(w, 'SE', 5);
    const r = applyAction(w, { type: 'deriv', accountId: 'p-af', key, qty: 10 }).world;
    const up = shiftRates(r, 0.01);
    expect(swapValueSEK(up, key)).toBeGreaterThan(SWAP_NOTIONAL * 0.01 * 3.5);
    expect(derivMarketValueSEK(up, acc(up))).toBeCloseTo(10 * swapValueSEK(up, key), 4);
    // Stäng: vinsten realiseras i kassan.
    const closed = applyAction(up, { type: 'deriv', accountId: 'p-af', key, qty: -10 });
    expect(closed.error).toBeUndefined();
    expect(acc(closed.world).cashSEK - acc(up).cashSEK).toBeCloseTo(10 * swapValueSEK(up, key), 2);
  });

  it('en swap kan inte utökas efter startdagen', () => {
    const w = createWorld(cfg);
    const key = currentSwapKey(w, 'SE', 5);
    const r = applyAction(w, { type: 'deriv', accountId: 'p-af', key, qty: 10 }).world;
    const later = { ...r, day: 5 };
    expect(applyAction(later, { type: 'deriv', accountId: 'p-af', key, qty: 5 }).error).toBe('Serien finns inte.');
  });

  it('säkerheten är 3 % av det nominella beloppet', () => {
    const w = createWorld(cfg);
    const key = currentSwapKey(w, 'SE', 2);
    const r = applyAction(w, { type: 'deriv', accountId: 'p-af', key, qty: -4 }).world;
    expect(derivMarginSEK(r, acc(r))).toBeCloseTo(4 * 0.03 * SWAP_NOTIONAL, -2);
  });

  it('swappar kan inte handlas på ISK', () => {
    const w = createWorld(cfg);
    const key = currentSwapKey(w, 'SE', 2);
    expect(applyAction(w, { type: 'deriv', accountId: 'p-isk', key, qty: 1 }).error).toMatch(/AF-konto/);
  });

  it('kvartalsbetalningen är rörlig minus fast ränta och swappen stängs vid förfall', () => {
    const w0 = createWorld(cfg);
    const key = swapKey('SE', 2, 0.01, 0);
    const w: World = { ...w0, day: 63, accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, derivs: [{ key, kind: 'swap', qty: 3, avgCost: 0 }] } : a)) };
    const floating = w.macro.perCountry.SE.policyRate + 0.002;
    const s = settleSwaps(w);
    expect(acc(s).cashSEK - acc(w).cashSEK).toBeCloseTo(3 * (floating - 0.01) * SWAP_NOTIONAL / 4, 4);
    expect(acc(settleSwaps({ ...w, day: 64 })).cashSEK).toBe(acc(w).cashSEK);
    const end = settleSwaps({ ...w, day: 504 });
    expect(acc(end).derivs.some((d) => d.key === key)).toBe(false);
  });
});
