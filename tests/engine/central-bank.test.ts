import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, stepDay } from '../../src/engine/world';
import { nextDecisionDay, ratePath, stepCentralBanks, DECISION_DAYS } from '../../src/engine/centralBank';
import { startChain } from '../../src/engine/chains';
import type { CentralBankState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 11, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const se = (w: World) => w.centralBanks!.find((b) => b.country === 'SE')!;
const withSe = (w: World, f: (b: CentralBankState) => Partial<CentralBankState>): World =>
  ({ ...w, centralBanks: w.centralBanks!.map((b) => (b.country === 'SE' ? { ...b, ...f(b) } : b)) });

describe('centralbanker', () => {
  it('beslutsdagarna följer kalendern', () => {
    expect(nextDecisionDay(0, 'SE')).toBe(DECISION_DAYS[0]);
    expect(nextDecisionDay(21, 'SE')).toBe(52);
    expect(nextDecisionDay(241, 'SE')).toBe(252 + 21);
    expect(nextDecisionDay(0, 'NO')).toBe(24);
  });

  it('räntan är oförändrad mellan beslutsdagar', () => {
    let w = createWorld(cfg);
    const r0 = w.macro.perCountry.SE.policyRate;
    for (let i = 0; i < 20; i++) w = stepDay(w);
    expect(w.day).toBe(20);
    expect(w.macro.perCountry.SE.policyRate).toBe(r0);
  });

  it('skuggräntan rör sig dagligen', () => {
    let w = createWorld(cfg);
    const s0 = se(w).shadowRate;
    for (let i = 0; i < 20; i++) w = stepDay(w);
    expect(se(w).shadowRate).not.toBe(s0);
  });

  it('beslut flyttar räntan 0,5 när skuggräntan ligger långt över', () => {
    let w = createWorld(cfg);
    const r0 = w.macro.perCountry.SE.policyRate;
    w = withSe({ ...w, day: 20 }, (b) => ({ shadowRate: r0 + 0.01 }));
    w = stepCentralBanks({ ...w, day: 21 });
    expect(w.macro.perCountry.SE.policyRate).toBeCloseTo(r0 + 0.005, 10);
    expect(se(w).nextDecisionDay).toBe(52);
    expect(se(w).lastDecision!.rate).toBeCloseTo(r0 + 0.005, 10);
  });

  it('beslut flyttar räntan 0,25 när avvikelsen är måttlig och håller när den är liten', () => {
    const w = createWorld(cfg);
    const r0 = w.macro.perCountry.SE.policyRate;
    const up = stepCentralBanks({ ...withSe(w, () => ({ shadowRate: r0 + 0.004 })), day: 21 });
    expect(up.macro.perCountry.SE.policyRate).toBeCloseTo(r0 + 0.0025, 10);
    const hold = stepCentralBanks({ ...withSe(w, () => ({ shadowRate: r0 + 0.001 })), day: 21 });
    expect(hold.macro.perCountry.SE.policyRate).toBeCloseTo(r0, 10);
  });

  it('överraskande höjning sänker drift för fastighet och höjer för bank', () => {
    const w0 = createWorld(cfg);
    const r0 = w0.macro.perCountry.SE.policyRate;
    const w = withSe({ ...w0, day: 21 }, () => ({ shadowRate: r0 + 0.01, path: [r0, r0, r0, r0] }));
    const after = stepCentralBanks(w);
    expect(se(after).lastDecision!.surprise).toBeCloseTo(0.005, 10);
    const fast = w.companies.find((c) => c.country === 'SE' && c.sector === 'fastighet' && c.status === 'listed')!;
    const bank = w.companies.find((c) => c.country === 'SE' && c.sector === 'bank' && c.status === 'listed')!;
    expect(after.companies.find((c) => c.id === fast.id)!.newsDrift).toBeLessThan(fast.newsDrift);
    expect(after.companies.find((c) => c.id === bank.id)!.newsDrift).toBeGreaterThan(bank.newsDrift);
    expect(after.news.at(-1)!.title).toMatch(/Riksbanken höjer styrräntan/);
    expect(after.news.at(-1)!.image).toBe('rantebesked');
  });

  it('ett överraskande besked visar begreppet räntebesked för en spelare som har handlat', () => {
    const w0 = createWorld(cfg);
    const r0 = w0.macro.perCountry.SE.policyRate;
    const base = withSe({ ...w0, day: 20 }, () => ({ shadowRate: r0 + 0.01, path: [r0, r0, r0, r0] }));
    const traded = setL(base, { trades: [{ day: 1, companyId: 'x', qty: 1, price: 1, avgCost: 1 }] });
    expect(L(stepDay(traded)).concepts.pending).toContain('rantebesked');
    expect(L(stepDay(base)).concepts.pending).not.toContain('rantebesked');
  });

  it('räntebanan har fyra steg som är multiplar av 0,25 procentenheter', () => {
    const w = createWorld(cfg);
    const r0 = w.macro.perCountry.SE.policyRate;
    const p = ratePath({ ...se(w), shadowRate: r0 + 0.012 }, r0);
    expect(p).toHaveLength(4);
    for (const r of p) expect(Math.abs(r * 400 - Math.round(r * 400))).toBeLessThan(1e-9);
    expect(p[3]).toBeGreaterThan(p[0]);
  });

  it('kedjan Räntan 500 procent ger ett extra räntebesked', () => {
    let w = createWorld(cfg);
    w = startChain({ ...w, day: 130 }, 'ranta500');
    for (let i = 0; i < 45; i++) w = stepDay(w);
    const ld = se(w).lastDecision!;
    expect(ld.day).toBe(172);
    expect(ld.surprise).toBeCloseTo(0.04, 6);
    expect(se(w).shadowRate).toBeGreaterThan(ld.rate - 0.01);
  });
});
