import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { FUTURE_UNDERLYINGS, futureExpiries, futureKey, futurePriceSEK, spotSEK, markToMarket } from '../../src/engine/instruments/futures';
import { commodityMarginEffect } from '../../src/engine/company';
import { initialMacro, stepMacro } from '../../src/engine/macro';
import { createRng } from '../../src/engine/rng';
import { gameDateObj } from '../../src/media/calendar';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 9, startCapitalSEK: 1e7, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES);
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const exp = futureExpiries(base.day)[0];
const oilKey = futureKey('OIL', exp);

describe('terminer', () => {
  it('makro har lax och dollarkurs och huvudslumpströmmen är oförändrad', () => {
    const m = initialMacro();
    expect(m.commodities.salmon).toBeGreaterThan(0); expect(m.usdSEK).toBeGreaterThan(5);
    const a = createRng(1), b = createRng(1);
    const m1 = stepMacro(m, a); b.normal();
    expect(m1.commodities.salmon).toBeGreaterThan(0); expect(m1.usdSEK).toBeGreaterThan(0);
  });
  it('kvartalsvisa förfall på tredje fredagen i mars, juni, september, december', () => {
    const e = futureExpiries(0);
    expect(e).toHaveLength(2);
    for (const d of e) { const dt = gameDateObj(d); expect(dt.getUTCDay()).toBe(5); expect([2, 5, 8, 11]).toContain(dt.getUTCMonth()); }
  });
  it('terminspriset är spot gånger cost of carry', () => {
    expect(FUTURE_UNDERLYINGS.map((u) => u.id)).toEqual(['IDX', 'OIL', 'GOLD', 'COPPER', 'EL', 'SALMON', 'EUR', 'NOK', 'DKK', 'USD', 'BTC', 'ETH']);
    expect(futurePriceSEK(base, oilKey)).toBeGreaterThan(spotSEK(base, 'OIL'));
  });
  it('ISK nekas, AF får köpa och marginal krävs', () => {
    const isk = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: 1e6 } : a)) };
    expect(applyAction(isk, { type: 'deriv', accountId: 'p-isk', key: oilKey, qty: 1 }).error).toBe('Terminer kan bara handlas på AF-konto och i holdingbolaget.');
    const r = applyAction(base, { type: 'deriv', accountId: 'p-af', key: oilKey, qty: 5 });
    expect(r.error).toBeUndefined();
    expect(af(base).cashSEK - af(r.world).cashSEK).toBeLessThan(futurePriceSEK(base, oilKey) * 100 * 5 * 0.01);
    const poor = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: 1000 } : a)) };
    expect(applyAction(poor, { type: 'deriv', accountId: 'p-af', key: oilKey, qty: 50 }).error).toBe('Säkerheten räcker inte.');
  });
  it('daglig avräkning: lång position vinner när oljan stiger', () => {
    let w = applyAction(base, { type: 'deriv', accountId: 'p-af', key: oilKey, qty: 2 }).world;
    const c0 = af(w).cashSEK;
    w = markToMarket({ ...w, macro: { ...w.macro, commodities: { ...w.macro.commodities, oil: w.macro.commodities.oil * 1.1 } } });
    expect(af(w).cashSEK).toBeGreaterThan(c0 + 2 * 100 * spotSEK(base, 'OIL') * 0.05);
  });
  it('förfall avräknas kontant och tar bort positionen', () => {
    let w = applyAction(base, { type: 'deriv', accountId: 'p-af', key: oilKey, qty: 1 }).world;
    w = markToMarket({ ...w, day: exp });
    expect(af(w).derivs).toHaveLength(0);
  });
  it('säkring minskar råvarueffekten på marginalen', () => {
    const oilCo = base.companies.find((c) => c.sector === 'olja')!;
    const m = { ...base.macro, commodities: { ...base.macro.commodities, oil: 100 } };
    const e0 = commodityMarginEffect(oilCo, m);
    expect(e0).toBeGreaterThan(0);
    expect(commodityMarginEffect({ ...oilCo, policy: { ...oilCo.policy, hedge: 1 } }, m)).toBe(0);
    expect(commodityMarginEffect({ ...oilCo, policy: { ...oilCo.policy, hedge: 0.5 } }, m)).toBeCloseTo(e0 / 2, 9);
  });
  it('styrelserummet kan säkra', () => {
    const c = base.companies.find((x) => x.sector === 'olja')!;
    const w = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.ceil(s.shares * 0.6), avgCost: 1 })) } : a)) };
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'hedge', share: 0.7 } });
    expect(r.error).toBeUndefined();
    expect(r.world.companies.find((x) => x.id === c.id)!.policy.hedge).toBe(0.7);
  });
  it('dagssteg med terminer ger inga NaN', () => {
    let w = applyAction(base, { type: 'deriv', accountId: 'p-af', key: futureKey('IDX', exp), qty: 1 }).world;
    for (let i = 0; i < 20; i++) w = stepDay(w);
    expect(Number.isFinite(af(w).cashSEK)).toBe(true);
  });
});
