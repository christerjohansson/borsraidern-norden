import { describe, it, expect } from 'vitest';
import { createWorld, stepDay, applyAction, HUMAN_ID } from '../../src/engine/world';
import { rollEvents, EVENT_TEMPLATES } from '../../src/engine/events';
import { startChain } from '../../src/engine/chains';
import { swapKey, settleSwaps, SWAP_NOTIONAL } from '../../src/engine/instruments/swaps';
import { newCompanyBond } from '../../src/engine/instruments/bonds';
import { propertyQuarter, fixedAllIn } from '../../src/engine/property';
import { createRng } from '../../src/engine/rng';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 31, startCapitalSEK: 1e10, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' };
const se = (w: World) => w.centralBanks!.find((b) => b.country === 'SE')!;
const get = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const own = (w: World, c: CompanyState): World => ({ ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: s.shares, avgCost: c.price })) } : a)) });

describe('v0.7 – rättningar efter granskningen', () => {
  it('V1: en slumpad räntehändelse ändrar inte styrräntan mellan beslutsdagar utan flyttar skuggräntan och banan', () => {
    const w0 = createWorld(cfg);
    const t = EVENT_TEMPLATES.find((x) => x.id === 'ranta-hojning-SE')!;
    // Hitta ett frö som drar just den händelsen.
    let found: ReturnType<typeof rollEvents> | undefined;
    for (let s = 1; s < 20000 && !found; s++) {
      const r = rollEvents({ ...w0, day: 5 }, createRng(s));
      if (r.news.some((n) => n.title.includes('Riksbanken') && n.title.includes('signalerar en högre'))) found = r;
    }
    expect(t).toBeDefined();
    expect(found).toBeDefined();
    expect(found!.world.macro.perCountry.SE.policyRate).toBe(w0.macro.perCountry.SE.policyRate);
    expect(se(found!.world).shadowRate).toBeCloseTo(se(w0).shadowRate + 0.0025, 10);
    expect(se(found!.world).path[0]).toBeGreaterThanOrEqual(se(w0).path[0]);
  });

  it('V2: efter ett räntelyft i en kedja är nästa beslut ingen falsk överraskning', () => {
    let w = createWorld(cfg);
    w = startChain({ ...w, day: 130 }, 'ranta500');
    while (w.day < 172) w = stepDay(w);
    expect(se(w).lastDecision!.day).toBe(172);
    while (w.day < 178) w = stepDay(w);
    const ld = se(w).lastDecision!;
    expect(ld.day).toBe(178);
    expect(Math.abs(ld.surprise)).toBeLessThan(0.0051);
  });

  it('V3: en swap som hållits en dag får bara en dags räntenetto', () => {
    const w0 = createWorld(cfg);
    const key = swapKey('SE', 10, 0.05, 62);
    const w: World = { ...w0, day: 63, accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, derivs: [{ key, kind: 'swap' as const, qty: -100, avgCost: 0 }] } : a)) };
    const floating = w.macro.perCountry.SE.policyRate + 0.002;
    const paid = af(settleSwaps(w)).cashSEK - af(w).cashSEK;
    expect(paid).toBeCloseTo(-100 * (floating - 0.05) * SWAP_NOTIONAL / 4 / 63, 2);
    const full: World = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, derivs: [{ key: swapKey('SE', 10, 0.05, 0), kind: 'swap' as const, qty: -100, avgCost: 0 }] } : a)) };
    expect(af(settleSwaps(full)).cashSEK - af(full).cashSEK).toBeCloseTo(-100 * (floating - 0.05) * SWAP_NOTIONAL / 4, 2);
  });

  it('V4: att binda mer ränta i ett fastighetsbolag ändrar bara den nya delen och längre bindning rullar långsammare', () => {
    const w0 = createWorld(cfg);
    const c0 = w0.companies.find((c) => c.property && c.property.fixedShare === 0.9)!;
    const b0 = c0.property!;
    const w = own(w0, c0);
    // Sänkt andel: den bundna räntan är oförändrad.
    const lower = get(applyAction(w, { type: 'corp', actor: HUMAN_ID, companyId: c0.id, op: { kind: 'rateHedge', share: 0.5, years: 5 } }).world, c0.id).property!;
    expect(lower.fixedShare).toBe(0.5);
    expect(lower.fixedRate).toBeCloseTo(b0.fixedRate, 10);
    // Höjd andel: blandränta mellan gammal och ny del.
    const higher = applyAction(w, { type: 'corp', actor: HUMAN_ID, companyId: c0.id, op: { kind: 'rateHedge', share: 1, years: 10 } }).world;
    const h = get(higher, c0.id).property!;
    expect(h.fixedRate).toBeGreaterThan(b0.fixedRate);
    expect(h.fixedRate).toBeLessThan(b0.fixedRate + (0.1 / 1) * 0.2);
    expect(h.fixedYears).toBe(10);
    // Rullningen går långsammare med tioårig bindning än med treårig (samma bok i övrigt).
    const c10 = get(higher, c0.id);
    const p10 = c10.property!;
    const target = Math.max(0.005, fixedAllIn(higher, c10, 10, p10.margin) - (p10.rateDiscount ?? 0));
    const after = get(propertyQuarter({ ...higher, day: 63 }, c10).world, c10.id).property!.fixedRate;
    expect(after).toBeCloseTo(p10.fixedRate * (1 - 1 / 40) + target / 40, 10);
  });

  it('V5: konvertering när man blankar samma aktie stänger blankningen i stället för att skapa två positioner', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && x.list === 'Large' && !x.bank && !x.property)!;
    const cls = (c.shareClasses.find((s) => s.listed) ?? c.shareClasses[0]).cls;
    const b = newCompanyBond(w0, c, 1e8, 3, true);
    const n = Math.floor((10 * 1000) / b.convertPrice!);
    const w: World = {
      ...w0, bonds: [...w0.bonds, b],
      accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [{ companyId: c.id, cls, qty: -(n + 50), avgCost: c.price }], derivs: [{ key: `BND:${b.id}`, kind: 'bond' as const, qty: 10, avgCost: 1000 }] } : a)),
    };
    const r = applyAction(w, { type: 'convert', accountId: 'p-af', bondId: b.id, qty: 10 });
    expect(r.error).toBeUndefined();
    const pos = af(r.world).positions.filter((p) => p.companyId === c.id && p.cls === cls);
    expect(pos).toHaveLength(1);
    expect(pos[0].qty).toBe(-50);
    expect(pos[0].avgCost).toBeCloseTo(c.price, 6);
  });

  it('V6: konvertering nekas under handelsförbud', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && x.list === 'Large' && !x.bank && !x.property)!;
    const b = newCompanyBond(w0, c, 1e8, 3, true);
    const w: World = {
      ...w0, bonds: [...w0.bonds, b],
      players: w0.players.map((p) => (p.id === HUMAN_ID ? { ...p, tradingBanUntil: 10 } : p)),
      accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, derivs: [{ key: `BND:${b.id}`, kind: 'bond' as const, qty: 10, avgCost: 1000 }] } : a)),
    };
    expect(applyAction(w, { type: 'convert', accountId: 'p-af', bondId: b.id, qty: 10 }).error).toMatch(/handelsförbud/);
  });
});
