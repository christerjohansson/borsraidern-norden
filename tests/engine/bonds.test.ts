import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { bondPriceSEK, bondYield, creditSpread, yieldCurve, isHighYield, straightBondSEK, RECOVERY } from '../../src/engine/instruments/bonds';
import { settleBonds } from '../../src/engine/instruments/bonds';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 5, startCapitalSEK: 1e7, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES);
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const gov10 = base.bonds.find((b) => b.id === 'gov-se-10')!;
const withRate = (w: World, r: number): World => ({ ...w, macro: { ...w.macro, perCountry: { ...w.macro.perCountry, SE: { ...w.macro.perCountry.SE, policyRate: r } } } });

describe('obligationer', () => {
  it('priset faller när räntan stiger', () => {
    expect(bondPriceSEK(withRate(base, 0.05), gov10)).toBeLessThan(bondPriceSEK(withRate(base, 0.01), gov10));
    expect(bondYield(withRate(base, 0.05), gov10)).toBeGreaterThan(bondYield(withRate(base, 0.01), gov10));
  });
  it('kreditspread efter skuldsättning', () => {
    const c = base.companies.find((x) => x.id === 'se-volv')!;
    const low = { ...c, debt: c.ttmEbit * 1, cash: 0 }, high = { ...c, debt: c.ttmEbit * 4, cash: 0 };
    expect(creditSpread(high)).toBeGreaterThan(creditSpread(low));
    expect(creditSpread({ ...c, ttmEbit: -1 })).toBeGreaterThan(0.04);
  });
  it('avkastningskurvan stiger med löptiden', () => {
    const y = yieldCurve(base, 'SE');
    expect(y.map((p) => p.years)).toEqual([2, 5, 10]);
    expect(y[2].y).toBeGreaterThan(y[0].y);
  });
  it('köp och kupong på AF', () => {
    let w = applyAction(base, { type: 'deriv', accountId: 'p-af', key: `BND:${gov10.id}`, qty: 100 }).world;
    expect(af(w).derivs[0]).toMatchObject({ kind: 'bond', qty: 100 });
    const div0 = af(w).dividendsYTD, cash0 = af(w).cashSEK;
    w = settleBonds({ ...w, day: gov10.issueDay + 252 }).world;
    expect(af(w).dividendsYTD - div0).toBeCloseTo(100 * 1000 * gov10.coupon, 0);
    expect(af(w).cashSEK - cash0).toBeCloseTo(100 * 1000 * gov10.coupon, 0);
  });
  it('blankning av obligationer nekas', () => {
    expect(applyAction(base, { type: 'deriv', accountId: 'p-af', key: `BND:${gov10.id}`, qty: -1 }).error).toBe('Obligationer och fonder kan inte blankas.');
  });
  it('förfall betalar nominellt och statsobligationen förnyas', () => {
    const gov2 = base.bonds.find((b) => b.id === 'gov-se-2')!;
    let w = applyAction(base, { type: 'deriv', accountId: 'p-af', key: `BND:${gov2.id}`, qty: 10 }).world;
    const cash0 = af(w).cashSEK;
    w = settleBonds({ ...w, day: gov2.maturityDay }).world;
    expect(af(w).derivs).toHaveLength(0);
    expect(af(w).cashSEK - cash0).toBeGreaterThanOrEqual(10 * 1000);
    expect(w.bonds.filter((b) => b.issuer === 'GOV-SE' && Math.round((b.maturityDay - b.issueDay) / 252) === 2 && b.maturityDay > gov2.maturityDay)).toHaveLength(1);
  });
  it('bolagsemission, kovenant och konkurs', () => {
    const c = base.companies.find((x) => x.id === 'se-volv')!;
    let w: World = { ...base, companies: base.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)), accounts: base.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.ceil(s.shares * 0.6), avgCost: 1 })) } : a)) };
    const tooMuch = applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'issueBond', amountLocal: c.ttmEbit * 10, years: 5, convertible: false } });
    expect(tooMuch.error).toMatch(/kovenant/i);
    const ok = applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'issueBond', amountLocal: 1e9, years: 5, convertible: true } });
    expect(ok.error).toBeUndefined();
    w = ok.world;
    const issue = w.bonds.find((b) => b.issuer === c.id)!;
    expect(issue.convertPrice).toBeGreaterThan(c.price);
    expect(w.companies.find((x) => x.id === c.id)!.debt).toBeCloseTo(c.debt + 1e9, 0);
    const straight = straightBondSEK(w, issue), conv = bondPriceSEK(w, issue);
    expect(conv).toBeGreaterThanOrEqual(straight);
    w = applyAction(w, { type: 'deriv', accountId: 'p-af', key: `BND:${issue.id}`, qty: 10 }).world;
    const cash0 = af(w).cashSEK;
    w = settleBonds({ ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, status: 'bankrupt' as const } : x)) }).world;
    expect(af(w).cashSEK - cash0).toBeCloseTo(10 * 1000 * RECOVERY, 0);
    expect(af(w).derivs).toHaveLength(0);
    expect(isHighYield(w, issue)).toBe(false);
  });
  it('dagssteg med obligationer ger inga NaN', () => {
    let w = applyAction(base, { type: 'deriv', accountId: 'p-af', key: `BND:${gov10.id}`, qty: 50 }).world;
    for (let i = 0; i < 30; i++) w = stepDay(w);
    expect(Number.isFinite(af(w).cashSEK)).toBe(true);
    expect(w.bonds.every((b) => Number.isFinite(bondPriceSEK(w, b)))).toBe(true);
  });
});
