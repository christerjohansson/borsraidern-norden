import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { riskWeighted, coreTier1, bankQuarter, paysDividend, CT1_MIN, LOAN_CALL_DAYS } from '../../src/engine/instruments/banks';
import { accountMargin } from '../../src/engine/instruments/trading';
import { macroWith } from './helpers';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 13, startCapitalSEK: 1e8, aiCount: 1 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES);
const bankCo = base.companies.find((c) => c.sector === 'bank' && c.country === 'SE')!;
const insCo = base.companies.find((c) => c.sector === 'forsakring')!;
const control = (w: World, id: string): World => {
  const c = w.companies.find((x) => x.id === id)!;
  return { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.ceil(s.shares * 0.6), avgCost: 1 })) } : a)) };
};
const risky = { govBonds: 0.05, mortgages: 0.2, consumer: 0.25, corporate: 0.2, highYield: 0.3 };

describe('banker och försäkringsbolag', () => {
  it('riskvägda tillgångar och kärnprimärkapital', () => {
    const b = bankCo.bank!;
    expect(riskWeighted(b)).toBeGreaterThan(0);
    expect(coreTier1(b, bankCo.equity)).toBeGreaterThan(CT1_MIN);
  });
  it('mer högrisk ger högre resultat i högkonjunktur och större förlust i lågkonjunktur', () => {
    const safe = bankCo;
    const hot = { ...bankCo, bank: { ...bankCo.bank!, ...Object.fromEntries(Object.entries(risky).map(([k, v]) => [k, v * (bankCo.bank!.mortgages + bankCo.bank!.govBonds + bankCo.bank!.consumer + bankCo.bank!.corporate + bankCo.bank!.highYield)])), allocation: risky } };
    const boom = macroWith(0.04), bust = macroWith(-0.04);
    expect(bankQuarter(hot, boom, 0).result).toBeGreaterThan(bankQuarter(safe, boom, 0).result);
    expect(bankQuarter(hot, bust, 0).result).toBeLessThan(bankQuarter(safe, bust, 0).result);
  });
  it('försäkringsbolag går med förlust vid storm', () => {
    expect(bankQuarter(insCo, macroWith(0.02), 1).result).toBeLessThan(0);
    expect(bankQuarter(insCo, macroWith(0.02), 0).result).toBeGreaterThan(0);
  });
  it('kapitalkrav under 10 % stoppar utdelning', () => {
    expect(paysDividend(bankCo)).toBe(true);
    expect(paysDividend({ ...bankCo, equity: bankCo.equity * 0.1 })).toBe(false);
    expect(paysDividend(base.companies.find((c) => c.sector === 'verkstad')!)).toBe(true);
  });
  it('allokering måste summera till 100 %', () => {
    const w = control(base, bankCo.id);
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: bankCo.id, op: { kind: 'bankPolicy', allocation: { ...risky, govBonds: 0.5 }, lendingMargin: 0.02 } }).error).toBe('Allokeringen måste summera till 100 %.');
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: bankCo.id, op: { kind: 'bankPolicy', allocation: risky, lendingMargin: 0.03 } });
    expect(r.error).toBeUndefined();
    expect(r.world.companies.find((c) => c.id === bankCo.id)!.bank!.allocation).toEqual(risky);
  });
  it('banken kan säga upp motspelarens lån; efter 63 dagar blir det marginalkrav', () => {
    let w = control(base, bankCo.id);
    w = { ...w, accounts: w.accounts.map((a) => (a.ownerId === 'ai1' ? { ...a, lenderId: bankCo.id, loanSEK: 1e6, cashSEK: 0, positions: [{ companyId: 'se-volv', cls: 'B', qty: 100000, avgCost: 1 }] } : a)) };
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: bankCo.id, op: { kind: 'bankLoanPolicy', ownerId: 'ai1', action: 'säg_upp' } });
    expect(r.error).toBeUndefined();
    w = r.world;
    const ai = w.accounts.find((a) => a.ownerId === 'ai1')!;
    expect(ai.loanCallDeadline).toBe(w.day + LOAN_CALL_DAYS);
    expect(accountMargin(w, ai).call).toBe(false);
    expect(accountMargin({ ...w, day: w.day + LOAN_CALL_DAYS }, ai).call).toBe(true);
  });
  it('vägrad kredit stoppar nya lån', () => {
    let w = control(base, bankCo.id);
    w = { ...w, accounts: w.accounts.map((a) => (a.ownerId === 'ai1' ? { ...a, lenderId: bankCo.id } : a)) };
    w = applyAction(w, { type: 'corp', actor: 'p', companyId: bankCo.id, op: { kind: 'bankLoanPolicy', ownerId: 'ai1', action: 'vägra' } }).world;
    const ai = w.accounts.find((a) => a.ownerId === 'ai1')!;
    expect(applyAction(w, { type: 'borrow', accountId: ai.id, amountSEK: 1000 }).error).toBe('Banken vägrar låna ut till dig.');
  });
  it('alla konton har en långivande bank', () => {
    expect(base.accounts.filter((a) => a.type === 'AF').every((a) => base.companies.find((c) => c.id === a.lenderId)?.sector === 'bank')).toBe(true);
  });
});
