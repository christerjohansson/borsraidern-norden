import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { newCompanyBond, settleBonds } from '../../src/engine/instruments/bonds';
import { totalShares } from '../../src/engine/company';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 17, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const acc = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const get = (w: World, id: string) => w.companies.find((c) => c.id === id)!;

function setup(convertible = true) {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && x.list === 'Large' && !x.bank && !x.property)!;
  const b = newCompanyBond(w0, c, 1e8, 3, convertible);
  const w: World = {
    ...w0, bonds: [...w0.bonds, b], nextId: w0.nextId + 1,
    companies: w0.companies.map((x) => (x.id === c.id ? { ...x, debt: x.debt + 1e8 } : x)),
    accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, derivs: [{ key: `BND:${b.id}`, kind: 'bond' as const, qty: 10, avgCost: 1000 }] } : a)),
  };
  return { w, c: get(w, c.id), b };
}

describe('konvertibler', () => {
  it('konvertering ger aktier och späder ut', () => {
    const { w, c, b } = setup();
    const n = Math.floor((10 * 1000) / b.convertPrice!);
    const r = applyAction(w, { type: 'convert', accountId: 'p-af', bondId: b.id, qty: 10 });
    expect(r.error).toBeUndefined();
    const c2 = get(r.world, c.id);
    expect(totalShares(c2)).toBe(totalShares(c) + n);
    expect(c2.debt).toBeCloseTo(c.debt - 10_000, 4);
    expect(r.world.bonds.find((x) => x.id === b.id)!.outstanding).toBe(b.outstanding - 10);
    expect(acc(r.world).derivs.some((d) => d.key === `BND:${b.id}`)).toBe(false);
    const pos = acc(r.world).positions.find((p) => p.companyId === c.id)!;
    expect(pos.qty).toBe(n);
    expect(pos.qty * pos.avgCost).toBeCloseTo(10_000 - ((10 * 1000) / b.convertPrice! - n) * c.price, 4);
  });

  it('nekas för vanliga obligationer och för fler enheter än man äger', () => {
    const plain = setup(false);
    expect(applyAction(plain.w, { type: 'convert', accountId: 'p-af', bondId: plain.b.id, qty: 1 }).error).toBe('Obligationen är inte konvertibel.');
    const conv = setup();
    expect(applyAction(conv.w, { type: 'convert', accountId: 'p-af', bondId: conv.b.id, qty: 11 }).error).toMatch(/Du äger bara 10/);
  });

  it('konverteras automatiskt vid förfall när det lönar sig, annars återbetalas den', () => {
    const { w, c, b } = setup();
    const atMaturity = { ...w, day: b.maturityDay };
    const high = { ...atMaturity, companies: atMaturity.companies.map((x) => (x.id === c.id ? { ...x, price: b.convertPrice! * 2 } : x)) };
    const hi = settleBonds(high).world;
    expect(acc(hi).positions.find((p) => p.companyId === c.id)!.qty).toBe(Math.floor((10 * 1000) / b.convertPrice!));
    const low = { ...atMaturity, companies: atMaturity.companies.map((x) => (x.id === c.id ? { ...x, price: b.convertPrice! * 0.5 } : x)) };
    const lo = settleBonds(low).world;
    expect(acc(lo).positions.some((p) => p.companyId === c.id)).toBe(false);
    expect(acc(lo).cashSEK).toBeGreaterThanOrEqual(acc(w).cashSEK + 10_000 - 1e-6);
  });
});
