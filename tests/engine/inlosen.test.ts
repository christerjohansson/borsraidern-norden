import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { callBond, shouldCall, autoCallBonds, CALL_PREMIUM, CALL_AFTER_DAYS, newCompanyBond } from '../../src/engine/instruments/bonds';
import { settleBonds } from '../../src/engine/instruments/bonds';
import { applyCorp as applyCorporate } from '../../src/engine/corporate';
import type { GameConfig, World } from '../../src/engine/types';
import type { BondIssue } from '../../src/engine/instruments/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 4, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };

function setup(coupon: number, opts: Partial<BondIssue> = {}) {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && x.debt > 0 && !x.bank && !x.property)!;
  const b: BondIssue = { id: 'obl-1', issuer: c.id, currency: 'SEK', coupon, issueDay: 0, maturityDay: 5 * 252, faceSEK: 1000, outstanding: 10_000, callableFromDay: CALL_AFTER_DAYS, ...opts };
  const w: World = {
    ...w0, day: CALL_AFTER_DAYS + 10, bonds: [...w0.bonds, b],
    accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, derivs: [{ key: 'BND:obl-1', kind: 'bond' as const, qty: 30, avgCost: 1000 }] } : a)),
  };
  return { w, c, b };
}
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;

describe('inlösen av obligationer i förtid', () => {
  it('nya bolagsobligationer kan lösas in efter två år, konvertibler aldrig', () => {
    const w = createWorld(cfg);
    const c = w.companies.find((x) => x.status === 'listed')!;
    expect(newCompanyBond(w, c, 1e8, 5, false).callableFromDay).toBe(w.day + CALL_AFTER_DAYS);
    expect(newCompanyBond(w, c, 1e8, 5, true).callableFromDay).toBeUndefined();
  });
  it('innehavaren får nominellt belopp plus premie, och positionen försvinner', () => {
    const { w } = setup(0.09);
    const before = af(w).cashSEK;
    const r = callBond(w, 'obl-1');
    expect(r.error).toBeUndefined();
    expect(af(r.world).cashSEK).toBeCloseTo(before + 30 * 1000 * (1 + CALL_PREMIUM), 6);
    expect(af(r.world).derivs.some((d) => d.key === 'BND:obl-1')).toBe(false);
    expect(r.world.bonds.some((b) => b.id === 'obl-1')).toBe(false);
  });
  it('ingen kupong efter inlösen', () => {
    const { w } = setup(0.09);
    const r = callBond(w, 'obl-1').world;
    const cash = af(r).cashSEK;
    const later = settleBonds({ ...r, day: 3 * 252 }).world;
    expect(af(later).cashSEK).toBe(cash);
  });
  it('bolaget refinansierar: skulden är densamma, premien betalas ur kassan', () => {
    const { w, c } = setup(0.09);
    const r = callBond(w, 'obl-1').world;
    const c2 = r.companies.find((x) => x.id === c.id)!;
    expect(c2.debt).toBeCloseTo(c.debt, 6);
    expect(c2.cash).toBeCloseTo(c.cash - 10_000 * 1000 * CALL_PREMIUM, 3);
  });
  it('går inte att lösa in före två år eller en konvertibel', () => {
    const { w } = setup(0.09);
    expect(callBond({ ...w, day: 100 }, 'obl-1').error).toMatch(/kan lösas in först/);
    const k = setup(0.09, { convertPrice: 100, callableFromDay: undefined });
    expect(callBond(k.w, 'obl-1').error).toMatch(/kan inte lösas in/);
  });
  it('lönar sig när räntan har fallit minst 1,5 procentenheter under kupongen', () => {
    expect(shouldCall(setup(0.15).w, setup(0.15).b)).toBe(true);
    expect(shouldCall(setup(0.0025).w, setup(0.0025).b)).toBe(false);
  });
  it('bolag som ingen människa styr löser in automatiskt och Börsposten skriver om det', () => {
    const { w, c } = setup(0.15);
    const r = autoCallBonds({ ...w, day: 21 * 30 });
    expect(r.bonds.some((b) => b.id === 'obl-1')).toBe(false);
    expect(r.news.at(-1)!.title).toBe(`${c.name} löser in obligationer i förtid`);
  });
  it('ett bolag som spelaren styr löser bara in när spelaren vill', () => {
    const { w, c } = setup(0.15);
    const big = c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.ceil(sc.shares * 0.6), avgCost: 1 }));
    const mine: World = {
      ...w, day: 21 * 30, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)),
      accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [...a.positions, ...big] } : a)),
    };
    expect(autoCallBonds(mine).bonds.some((b) => b.id === 'obl-1')).toBe(true);
    const r = applyCorporate(mine, HUMAN_ID, c.id, { kind: 'callBond', bondId: 'obl-1' });
    expect(r.error).toBeUndefined();
    expect(r.world.bonds.some((b) => b.id === 'obl-1')).toBe(false);
  });
  it('några stora bolag har obligationer som kan lösas in redan vid start', () => {
    const w = createWorld(cfg);
    const corp = w.bonds.filter((b) => w.companies.some((c) => c.id === b.issuer));
    expect(corp.length).toBeGreaterThanOrEqual(8);
    expect(corp.every((b) => b.callableFromDay !== undefined && b.callableFromDay <= 126)).toBe(true);
  });
});
