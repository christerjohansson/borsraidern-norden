import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { applyCorp } from '../../src/engine/corporate';
import { bankQuarter, solvencyRatio, DEFAULT_INSURANCE, paysDividend, stepSolvency } from '../../src/engine/instruments/banks';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 51, startCapitalSEK: 1e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const w0 = createWorld(cfg);
const insurer = w0.companies.find((c) => c.sector === 'forsakring' && c.bank)!;
const bank = w0.companies.find((c) => c.sector === 'bank' && c.bank)!;
const withIns = (c: CompanyState, s: Partial<typeof DEFAULT_INSURANCE>): CompanyState => ({ ...c, bank: { ...c.bank!, insurance: { ...DEFAULT_INSURANCE, ...s } } });
const q = (c: CompanyState, cat = 0) => bankQuarter(c, w0.macro, cat);

describe('försäkringsbolagets inställningar', () => {
  it('standardinställningarna ger samma resultat som tidigare modell', () => {
    expect(DEFAULT_INSURANCE).toEqual({ pace: 0, premium: 1, reinsurance: 0, equities: 0, prudence: 1 });
    expect(q(withIns(insurer, {})).result).toBeCloseTo(q(insurer).result, 6);
  });
  it('snabbare underwriting ger mer försäkringskapital men högre skadekostnader', () => {
    const slow = q(withIns(insurer, { pace: 0 })), fast = q(withIns(insurer, { pace: 0.3 }));
    expect(fast.book.deposits).toBeGreaterThan(slow.book.deposits);
    expect(fast.result).toBeLessThan(slow.result);
  });
  it('låga premier vinner marknad men går med förlust på försäkringarna', () => {
    const cheap = q(withIns(insurer, { premium: 0.8 })), dear = q(withIns(insurer, { premium: 1.2 }));
    expect(cheap.book.deposits).toBeGreaterThan(dear.book.deposits);
    expect(cheap.result).toBeLessThan(dear.result);
  });
  it('återförsäkring kostar i normala år men skyddar vid en katastrof', () => {
    const none = withIns(insurer, { reinsurance: 0 }), lots = withIns(insurer, { reinsurance: 0.6 });
    expect(q(lots).result).toBeLessThan(q(none).result);
    expect(q(lots, 1).result).toBeGreaterThan(q(none, 1).result);
  });
  it('försiktiga reserver sänker resultatet nu och släpps senare', () => {
    const p = withIns(insurer, { prudence: 1.2 });
    const r1 = q(p);
    expect(r1.result).toBeLessThan(q(withIns(insurer, {})).result);
    expect(r1.book.reserveBuffer!).toBeGreaterThan(0);
    const later = q({ ...insurer, bank: { ...r1.book, insurance: { ...DEFAULT_INSURANCE } } });
    expect(later.book.reserveBuffer!).toBeLessThan(r1.book.reserveBuffer!);
  });
  it('aktier i placeringarna sänker solvenskvoten', () => {
    expect(solvencyRatio(withIns(insurer, { equities: 0.4 }))).toBeLessThan(solvencyRatio(withIns(insurer, { equities: 0 })));
    expect(Number.isFinite(solvencyRatio(withIns({ ...insurer, equity: 0 }, {})))).toBe(true);
  });
  it('inställningarna ändras av den som kontrollerar bolaget och kontrolleras', () => {
    const w: World = { ...w0, companies: w0.companies.map((c) => (c.id === insurer.id ? { ...c, controllerId: 'p' } : c)), accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: insurer.shareClasses.map((s) => ({ companyId: insurer.id, cls: s.cls, qty: s.shares, avgCost: 1 })) } : a)) };
    const ok = applyCorp(w, 'p', insurer.id, { kind: 'insurancePolicy', settings: { pace: 0.2, premium: 0.9, reinsurance: 0.3, equities: 0.2, prudence: 1.1 } });
    expect(ok.error).toBeUndefined();
    expect(ok.world.companies.find((c) => c.id === insurer.id)!.bank!.insurance!.pace).toBe(0.2);
    expect(applyCorp(w, 'p', insurer.id, { kind: 'insurancePolicy', settings: { ...DEFAULT_INSURANCE, premium: 2 } }).error).toMatch(/Premienivån/);
    expect(applyCorp(w, 'p', bank.id, { kind: 'insurancePolicy', settings: DEFAULT_INSURANCE }).error).toBeTruthy();
  });
  it('tillsynen stoppar utdelning under 100 % och avvecklar under 50 % två kvartal i rad', () => {
    const weak = { ...withIns(insurer, {}), equity: 1 };
    expect(paysDividend(weak)).toBe(false);
    let w: World = { ...w0, day: 63, companies: w0.companies.map((c) => (c.id === insurer.id ? weak : c)) };
    w = stepSolvency(w);
    expect(w.news.some((n) => n.companyId === insurer.id && /solvens/i.test(n.title))).toBe(true);
    w = stepSolvency({ ...w, day: 126 });
    expect(w.companies.find((c) => c.id === insurer.id)!.status).toBe('bankrupt');
  });
});

describe('bankens inlåningsränta', () => {
  it('högre inlåningsränta drar in mer inlåning men kostar mer', () => {
    const low = q({ ...bank, bank: { ...bank.bank!, depositSpread: -0.01 } }), high = q({ ...bank, bank: { ...bank.bank!, depositSpread: 0.01 } });
    expect(high.book.deposits).toBeGreaterThan(low.book.deposits);
    expect(high.result).toBeLessThan(low.result);
    expect(q({ ...bank, bank: { ...bank.bank!, depositSpread: 0 } }).result).toBeCloseTo(q(bank).result, 6);
  });
  it('ändras med styrelseåtgärden depositRate inom ±1 procentenhet', () => {
    const w: World = { ...w0, accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: bank.shareClasses.map((s) => ({ companyId: bank.id, cls: s.cls, qty: s.shares, avgCost: 1 })) } : a)) };
    expect(applyCorp(w, 'p', bank.id, { kind: 'depositRate', spread: 0.005 }).world.companies.find((c) => c.id === bank.id)!.bank!.depositSpread).toBe(0.005);
    expect(applyCorp(w, 'p', bank.id, { kind: 'depositRate', spread: 0.05 }).error).toMatch(/1 procentenhet/);
    void applyAction;
  });
});
