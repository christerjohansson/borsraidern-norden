import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, stepDay, applyAction, HUMAN_ID } from '../../src/engine/world';
import { initPropertyBook, stepProperty, propertyQuarter, ltv, icr, inBreach } from '../../src/engine/property';
import { interestRate } from '../../src/engine/rates';
import { creditSpread } from '../../src/engine/instruments/bonds';
import { startChain } from '../../src/engine/chains';
import { migrateWorld } from '../../src/save/migrate';
import type { CompanyState, GameConfig, MacroState, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 21, startCapitalSEK: 1e10, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const props = (w: World) => w.companies.filter((c) => c.sector === 'fastighet');
const get = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const put = (w: World, c: CompanyState): World => ({ ...w, companies: w.companies.map((x) => (x.id === c.id ? c : x)) });
const rateUp = (m: MacroState, d: number): MacroState => ({ ...m, perCountry: { ...m.perCountry, SE: { ...m.perCountry.SE, policyRate: m.perCountry.SE.policyRate + d } } });
/** Ge spelaren hela bolaget så att styrelsebeslut går igenom. */
function own(w: World, c: CompanyState): World {
  return { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: s.shares, avgCost: c.price })) } : a)) };
}

describe('fastighetsbok', () => {
  it('fastighetsbolag får LTV mellan 0,40 och 0,55, andra bolag ingen bok', () => {
    const w = createWorld(cfg);
    expect(props(w).length).toBeGreaterThan(20);
    for (const c of props(w)) {
      expect(c.property).toBeDefined();
      expect(ltv(c)).toBeGreaterThanOrEqual(0.4 - 1e-9);
      expect(ltv(c)).toBeLessThanOrEqual(0.55 + 1e-9);
      expect(c.property!.ladder).toHaveLength(12);
    }
    const other = w.companies.find((c) => c.sector === 'verkstad')!;
    expect(other.property).toBeUndefined();
    expect(initPropertyBook(other, w.macro, 0)).toBeUndefined();
  });

  it('inget fastighetsbolag bryter mot lånevillkoren vid start, inte heller med hög ränta (Island, Norge)', () => {
    const w = createWorld(cfg);
    for (const c of props(w)) {
      expect(inBreach(c, w.macro)).toBe(false);
      expect(icr(c, w.macro)).toBeGreaterThanOrEqual(2 - 1e-9);
    }
  });

  it('bunden ränta rullar mot marknaden men behåller bolagets rabatt', () => {
    const w = createWorld(cfg);
    const c = props(w).find((x) => x.country === 'IS')!;
    const r0 = c.property!.fixedRate;
    let ww = { ...w, day: 63 };
    for (let q = 1; q <= 4; q++) ww = propertyQuarter({ ...ww, day: 63 * q }, get(ww, c.id)).world;
    expect(Math.abs(get(ww, c.id).property!.fixedRate - r0)).toBeLessThan(0.002);
  });

  it('migrering till v6 ger fastighetsbolagen en bok', () => {
    const w = createWorld(cfg);
    const v5 = { ...w, version: 5, companies: w.companies.map(({ property: _p, ...c }) => c) } as World;
    const m = migrateWorld(v5);
    expect(props(m).every((c) => c.property)).toBe(true);
  });

  it('höjd ränta sänker fastighetsvärdet och höjer LTV', () => {
    const w = createWorld(cfg);
    let c = props(w).find((x) => x.country === 'SE')!;
    const v0 = c.property!.valueLocal, l0 = ltv(c);
    const m = rateUp(w.macro, 0.02);
    for (let i = 0; i < 252; i++) c = stepProperty(c, m);
    expect(c.property!.valueLocal).toBeLessThan(v0 * 0.9);
    expect(ltv(c)).toBeGreaterThan(l0);
  });

  it('värdeförändringen går till eget kapital', () => {
    const w = createWorld(cfg);
    const c0 = props(w)[0];
    const c1 = stepProperty(c0, rateUp(w.macro, 0.02));
    expect(c1.equity - c0.equity).toBeCloseTo(c1.property!.valueLocal - c0.property!.valueLocal, 4);
  });

  it('räntekostnaden blandar bunden och rörlig ränta', () => {
    const w = createWorld(cfg);
    const c = props(w)[0];
    const b = c.property!;
    const r = w.macro.perCountry[c.country].policyRate;
    expect(interestRate(c, w.macro)).toBeCloseTo(b.fixedShare * b.fixedRate + (1 - b.fixedShare) * (r + b.margin), 10);
  });

  it('kovenantbrott två kvartal i rad ger tvångsförsäljning till 15 % rabatt', () => {
    const w0 = createWorld(cfg);
    const c0 = props(w0)[0];
    const b = c0.property!;
    const c = { ...c0, debt: b.valueLocal * 0.7, property: { ...b, breachQuarters: 1 } };
    expect(inBreach(c, w0.macro)).toBe(true);
    const w = put({ ...w0, day: 63 }, c);
    const r = propertyQuarter(w, get(w, c.id));
    const after = get(r.world, c.id);
    expect(after.property!.valueLocal).toBeCloseTo(b.valueLocal * 0.9, 2);
    expect(after.debt).toBeCloseTo(c.debt - b.valueLocal * 0.1 * 0.85, 2);
    expect(r.news.some((n) => /säljer fastigheter/.test(n.title))).toBe(true);
  });

  it('brutna lånevillkor i ett eget fastighetsbolag visar begreppet kovenant', () => {
    const w0 = createWorld(cfg);
    const c0 = props(w0)[0];
    const c = { ...c0, debt: c0.property!.valueLocal * 0.7 };
    const w = own(put({ ...w0, day: 62 }, c), c);
    expect(L(stepDay(w)).concepts.pending).toContain('kovenant');
  });

  it('första brottet ger nyhet och högre kreditspread', () => {
    const w0 = createWorld(cfg);
    const c0 = props(w0)[0];
    const c = { ...c0, debt: c0.property!.valueLocal * 0.7 };
    const w = put({ ...w0, day: 63 }, c);
    const s0 = creditSpread(c);
    const r = propertyQuarter(w, c);
    const after = get(r.world, c.id);
    expect(after.property!.breachQuarters).toBe(1);
    expect(creditSpread(after)).toBeGreaterThan(s0 + 0.02);
    expect(r.news.some((n) => /bryter mot lånevillkoren/.test(n.title))).toBe(true);
  });

  it('stängd marknad: förfallande lån betalas med kassan, annars säljs fastigheter till 20 % rabatt', () => {
    const w0 = createWorld(cfg);
    const c0 = props(w0)[0];
    const b = c0.property!;
    const debt = b.valueLocal * 0.75;
    const tranche = debt / 10;
    const base = { ...c0, debt, property: { ...b, breachQuarters: 1, ladder: [{ day: 63, amount: tranche }, { day: 500, amount: debt - tranche }] } };
    const closed = { ...w0, day: 63, macro: { ...w0.macro, sentiment: -0.6 } };
    // Kassan räcker.
    const rich = { ...base, cash: tranche * 2 };
    const a = get(propertyQuarter(put(closed, rich), rich).world, c0.id);
    expect(a.cash).toBeCloseTo(rich.cash - tranche, 2);
    expect(a.property!.ladder.reduce((s, l) => s + l.amount, 0)).toBeCloseTo(debt - tranche, 2);
    // Kassan räcker inte: försäljning till 20 % rabatt.
    const poor = { ...base, cash: 0 };
    const p = get(propertyQuarter(put(closed, poor), poor).world, c0.id);
    expect(p.property!.valueLocal).toBeLessThan(b.valueLocal - tranche);
    expect(p.cash).toBeGreaterThanOrEqual(-1e-6);
    // Öppen marknad: tranchen förlängs tre år.
    const open = get(propertyQuarter(put({ ...w0, day: 63 }, rich), rich).world, c0.id);
    expect(open.cash).toBeCloseTo(rich.cash, 2);
    expect(open.property!.ladder.some((l) => l.day === 63 + 756)).toBe(true);
  });

  it('sellProperty sänker skulden och fastighetsvärdet', () => {
    const w0 = createWorld(cfg);
    const c = props(w0)[0];
    const w = own(w0, c);
    const r = applyAction(w, { type: 'corp', actor: HUMAN_ID, companyId: c.id, op: { kind: 'sellProperty', share: 0.2 } });
    expect(r.error).toBeUndefined();
    const a = get(r.world, c.id);
    expect(a.property!.valueLocal).toBeCloseTo(c.property!.valueLocal * 0.8, 2);
    expect(a.debt).toBeLessThan(c.debt);
    expect(a.ttmEbit).toBeCloseTo(c.ttmEbit * 0.8, 2);
  });

  it('buyProperty ökar värdet och skulden', () => {
    const w0 = createWorld(cfg);
    const c = { ...props(w0)[0], cash: 1e10 };
    const w = own(put(w0, c), c);
    const r = applyAction(w, { type: 'corp', actor: HUMAN_ID, companyId: c.id, op: { kind: 'buyProperty', amountLocal: 1e9 } });
    expect(r.error).toBeUndefined();
    const a = get(r.world, c.id);
    expect(a.property!.valueLocal).toBeCloseTo(c.property!.valueLocal + 1e9, 2);
    expect(a.debt).toBeCloseTo(c.debt + 1e9 * 1.03 * 0.5, 2);
  });

  it('rateHedge låser räntan för ett vanligt bolag', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.sector === 'verkstad' && x.debt > 0)!;
    const w = own(w0, c);
    const r = applyAction(w, { type: 'corp', actor: HUMAN_ID, companyId: c.id, op: { kind: 'rateHedge', share: 1, years: 5 } });
    expect(r.error).toBeUndefined();
    const h = get(r.world, c.id);
    expect(h.rateFix!.share).toBe(1);
    expect(h.rateFix!.untilDay).toBe(5 * 252);
    expect(interestRate(h, rateUp(w0.macro, 0.03))).toBeCloseTo(interestRate(h, w0.macro), 10);
    const err = applyAction(w, { type: 'corp', actor: HUMAN_ID, companyId: c.id, op: { kind: 'rateHedge', share: 1.5, years: 5 } });
    expect(err.error).toBeDefined();
  });

  it('rateHedge för fastighetsbolag sätter bunden andel', () => {
    const w0 = createWorld(cfg);
    const c = props(w0)[0];
    const r = applyAction(own(w0, c), { type: 'corp', actor: HUMAN_ID, companyId: c.id, op: { kind: 'rateHedge', share: 0.9, years: 10 } });
    expect(get(r.world, c.id).property!.fixedShare).toBe(0.9);
  });

  it('räntechocken fäller högst hälften av fastighetsbolagen på två år', () => {
    let w = createWorld({ ...cfg, seed: 3 });
    w = startChain({ ...w, day: 130 }, 'rantechocken');
    const n = props(w).length;
    for (let i = 0; i < 504; i++) w = stepDay(w);
    const dead = props(w).filter((c) => c.status === 'bankrupt').length;
    expect(dead).toBeLessThanOrEqual(n / 2);
    expect(props(w).some((c) => icr(c, w.macro) < 3)).toBe(true);
  }, 120_000);
});
