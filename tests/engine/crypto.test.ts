import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { initialMacro, stepMacro } from '../../src/engine/macro';
import { createRng } from '../../src/engine/rng';
import { futureExpiries, futureKey, FUTURE_UNDERLYINGS } from '../../src/engine/instruments/futures';
import { newAccount } from '../../src/engine/accounts';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 71, startCapitalSEK: 1e8, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const trade = (w: World, accountId: string, key: string, qty: number) => applyAction(w, { type: 'deriv', accountId, key, qty });

describe('krypto', () => {
  it('kryptopriserna rör sig kraftigt men förblir positiva', () => {
    let m = initialMacro();
    const rng = createRng(5);
    const start = m.crypto.btc;
    let maxMove = 0;
    for (let i = 0; i < 500; i++) { const prev = m.crypto.btc; m = stepMacro(m, rng); maxMove = Math.max(maxMove, Math.abs(m.crypto.btc / prev - 1)); expect(m.crypto.btc).toBeGreaterThan(0); expect(m.crypto.eth).toBeGreaterThan(0); }
    expect(m.crypto.btc).not.toBe(start);
    expect(maxMove).toBeGreaterThan(0.05);
  });
  it('spot bara på AF, ingen blankning, vinst bokas', () => {
    const isk = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: 1e7 } : a)) };
    expect(trade(isk, 'p-isk', 'CRY:BTC', 10).error).toBe('Krypto kan bara handlas på AF-konto och i holdingbolaget.');
    expect(trade(base, 'p-af', 'CRY:BTC', -1).error).toBe('Krypto kan inte blankas.');
    let w = trade(base, 'p-af', 'CRY:BTC', 100).world;
    expect(af(w).derivs[0]).toMatchObject({ kind: 'crypto', qty: 100 });
    w = { ...w, macro: { ...w.macro, crypto: { ...w.macro.crypto, btc: w.macro.crypto.btc * 1.5 } } };
    w = trade(w, 'p-af', 'CRY:BTC', -100).world;
    expect(af(w).realizedGainsYTD).toBeGreaterThan(0);
  });
  it('terminer på bitcoin och ethereum', () => {
    expect(FUTURE_UNDERLYINGS.map((u) => u.id)).toContain('BTC');
    expect(trade(base, 'p-af', futureKey('BTC', futureExpiries(base.day)[0]), 1).error).toBeUndefined();
  });
});

describe('fysiska råvaror', () => {
  const holding = (): World => ({ ...base, accounts: [...base.accounts, { ...newAccount('p-holding', 'p', 'HOLDING', 1e8), name: 'Holding AB' }] });
  it('nekas på AF, tillåts för holdingbolag', () => {
    expect(trade(base, 'p-af', 'PHY:GOLD', 1).error).toBe('Fysiska råvaror kan bara ägas av bolag (inte banker) och holdingbolag.');
    expect(trade(holding(), 'p-holding', 'PHY:GOLD', 10).error).toBeUndefined();
  });
  it('lagringskostnad dras från kassan', () => {
    let w = trade(holding(), 'p-holding', 'PHY:OIL', 100).world;
    // Låg ränta så att inlåningsräntan inte döljer lagringskostnaden.
    w = { ...w, macro: { ...w.macro, perCountry: { ...w.macro.perCountry, SE: { ...w.macro.perCountry.SE, policyRate: 0.004 } } } };
    const cash0 = w.accounts.find((a) => a.id === 'p-holding')!.cashSEK;
    w = stepDay(w);
    const h = w.accounts.find((a) => a.id === 'p-holding')!;
    expect(h.cashSEK).toBeLessThan(cash0 + 1);
    expect(Number.isFinite(h.cashSEK)).toBe(true);
  });
});
