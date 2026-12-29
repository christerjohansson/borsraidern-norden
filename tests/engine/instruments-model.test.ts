import { describe, it, expect } from 'vitest';
import { createWorld } from '../../src/engine/world';
import { migrateWorld } from '../../src/save/migrate';
import { validateWorld } from '../../src/save/validate';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 7, startCapitalSEK: 1e8, aiCount: 1 as const, aiDifficulty: 'normal' as const, eventFrequency: 1, antitrust: true, playerName: 'T' };

describe('instrumentmodell och version 3', () => {
  const w = createWorld(cfg, ALL_COMPANIES);
  it('ny värld är version 3 och alla konton har derivs', () => {
    expect(w.version).toBe(7);
    expect(w.accounts.every((a) => Array.isArray(a.derivs))).toBe(true);
  });
  it('statsobligationer 2, 5 och 10 år för alla länder samt svenska bostadsobligationer', () => {
    for (const c of ['SE', 'FI', 'DK', 'NO', 'IS']) {
      const years = w.bonds.filter((b) => b.issuer === `GOV-${c}`).map((b) => Math.round((b.maturityDay - b.issueDay) / 252)).sort((a, b) => a - b);
      expect(years).toEqual([2, 5, 10]);
    }
    expect(w.bonds.some((b) => b.issuer === 'BOST-SE')).toBe(true);
    expect(w.bonds.every((b) => b.faceSEK === 1000 && b.coupon > 0)).toBe(true);
  });
  it('fonder: Norden, ett per land, räntefond, bull3 och bear3', () => {
    const kinds = w.funds.map((f) => `${f.kind}:${f.country ?? ''}`);
    expect(kinds).toContain('index:');
    for (const c of ['SE', 'FI', 'DK', 'NO', 'IS']) expect(kinds).toContain(`index:${c}`);
    for (const k of ['ranta:', 'bull3:', 'bear3:']) expect(kinds).toContain(k);
    expect(w.funds.every((f) => f.navSEK > 0 && f.units > 0)).toBe(true);
  });
  it('banker och försäkringsbolag har en bankbok', () => {
    const fin = w.companies.filter((c) => c.sector === 'bank' || c.sector === 'forsakring');
    expect(fin.length).toBeGreaterThan(5);
    expect(fin.every((c) => c.bank && c.bank.deposits > 0)).toBe(true);
    expect(w.companies.filter((c) => c.sector === 'verkstad').every((c) => !c.bank)).toBe(true);
  });
  it('migrerar version 2 till 3 utan att tappa positioner', () => {
    const v2 = structuredClone(w) as unknown as Record<string, unknown> & World;
    v2.version = 2 as never;
    delete (v2 as Partial<World>).bonds; delete (v2 as Partial<World>).funds;
    v2.accounts = v2.accounts.map((a) => { const { derivs: _d, ...rest } = a; return { ...rest, positions: [{ companyId: 'se-volv', cls: 'B', qty: 10, avgCost: 1 }] } as never; });
    v2.companies = v2.companies.map((c) => { const { bank: _b, ...rest } = c; return rest as never; });
    const m = migrateWorld(v2);
    expect(m.version).toBe(7);
    expect(m.accounts[0].positions).toHaveLength(1);
    expect(m.accounts.every((a) => Array.isArray(a.derivs))).toBe(true);
    expect(m.bonds.length).toBeGreaterThan(10);
    expect(m.funds.length).toBeGreaterThan(5);
    expect(m.companies.find((c) => c.sector === 'bank')!.bank).toBeTruthy();
  });
  it('validering accepterar version 3 och avvisar trasiga derivs', () => {
    expect(() => validateWorld(structuredClone(w))).not.toThrow();
    const bad = structuredClone(w); (bad.accounts[0] as { derivs: unknown }).derivs = 'x';
    expect(() => validateWorld(bad)).toThrow();
  });
});
