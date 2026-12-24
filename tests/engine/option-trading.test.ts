import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { expiries, strikes, optionKey, optionValueSEK } from '../../src/engine/instruments/options';
import { settleExpiries, accountMargin, forceLiquidateAll, OPTION_CONTRACT } from '../../src/engine/instruments/trading';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 3, startCapitalSEK: 1e7, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES);
const volvo = base.companies.find((c) => c.id === 'se-volv')!;
const exp = expiries(base.day)[0];
const atm = strikes(volvo.price)[4];
const callKey = optionKey(volvo.id, true, atm, exp);
const putKey = optionKey(volvo.id, false, atm, exp);
const act = (w: World, accountId: string, key: string, qty: number) => applyAction(w, { type: 'deriv', accountId, key, qty });
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const withPrice = (w: World, id: string, price: number, status?: 'bankrupt'): World => ({ ...w, day: exp, companies: w.companies.map((c) => (c.id === id ? { ...c, price, ...(status ? { status } : {}) } : c)) });

describe('optionshandel', () => {
  it('köp av köpoptioner kostar premie plus spread', () => {
    const r = act(base, 'p-af', callKey, 10);
    expect(r.error).toBeUndefined();
    const cost = af(base).cashSEK - af(r.world).cashSEK;
    const mid = optionValueSEK(base, callKey) * OPTION_CONTRACT * 10;
    expect(cost).toBeGreaterThan(mid);
    expect(cost).toBeLessThan(mid * 1.05 + 10);
    expect(af(r.world).derivs[0]).toMatchObject({ key: callKey, kind: 'option', qty: 10 });
  });
  it('ISK kan köpa men inte utfärda', () => {
    const w = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: 1e6 } : a)) };
    expect(act(w, 'p-isk', callKey, 1).error).toBeUndefined();
    expect(act(w, 'p-isk', callKey, -1).error).toBe('Optioner kan bara utfärdas på AF-konto.');
  });
  it('utfärdande kräver säkerhet', () => {
    const poor = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: 1000 } : a)) };
    expect(act(poor, 'p-af', callKey, -50).error).toBe('Säkerheten räcker inte.');
    expect(act(base, 'p-af', callKey, -5).error).toBeUndefined();
  });
  it('okänd serie avvisas', () => {
    expect(act(base, 'p-af', optionKey(volvo.id, true, atm * 7.3, exp), 1).error).toBe('Serien finns inte.');
    expect(act(base, 'p-af', 'OPT:se-volv:C:100:99999', 1).error).toBe('Serien finns inte.');
  });
  it('köpoption i pengarna löses fysiskt vid förfall', () => {
    let w = act(base, 'p-af', callKey, 10).world;
    const cashBefore = af(w).cashSEK;
    w = settleExpiries(withPrice(w, volvo.id, atm * 1.3)).world;
    const pos = af(w).positions.find((p) => p.companyId === volvo.id)!;
    expect(pos.qty).toBe(10 * OPTION_CONTRACT);
    expect(cashBefore - af(w).cashSEK).toBeCloseTo(atm * 10 * OPTION_CONTRACT, 0);
    expect(af(w).derivs).toHaveLength(0);
  });
  it('utanför pengarna förfaller värdelös och premien blir förlust', () => {
    let w = act(base, 'p-af', callKey, 10).world;
    const g0 = af(w).realizedGainsYTD;
    w = settleExpiries(withPrice(w, volvo.id, atm * 0.7)).world;
    expect(af(w).derivs).toHaveLength(0);
    expect(af(w).positions.find((p) => p.companyId === volvo.id)).toBeUndefined();
    expect(af(w).realizedGainsYTD).toBeLessThan(g0);
  });
  it('indexoption avräknas kontant', () => {
    const idxExp = expiries(base.day)[0];
    const lvl = 1000;
    const k = strikes(lvl)[4];
    let w = act(base, 'p-af', optionKey('IDX', true, k, idxExp), 2).world;
    const c0 = af(w).cashSEK;
    w = { ...w, day: idxExp, indexHistory: [...w.indexHistory, w.indexHistory[0] * 1.2] };
    w = settleExpiries(w).world;
    expect(af(w).cashSEK - c0).toBeCloseTo(2 * OPTION_CONTRACT * (1200 - k), 0);
    expect(af(w).positions).toHaveLength(0);
  });
  it('konkurs: köpoption värdelös, säljoption till lösenpris, inga NaN', () => {
    let w = act(base, 'p-af', callKey, 5).world;
    w = act(w, 'p-af', putKey, 5).world;
    const c0 = af(w).cashSEK;
    w = settleExpiries(withPrice(w, volvo.id, 0.01, 'bankrupt')).world;
    expect(Number.isFinite(af(w).cashSEK)).toBe(true);
    expect(af(w).cashSEK - c0).toBeCloseTo(5 * OPTION_CONTRACT * atm, 0);
    expect(af(w).positions).toHaveLength(0);
  });
  it('vinst vid stängning bokas', () => {
    let w = act(base, 'p-af', callKey, 10).world;
    w = { ...w, companies: w.companies.map((c) => (c.id === volvo.id ? { ...c, price: c.price * 1.2 } : c)) };
    w = act(w, 'p-af', callKey, -10).world;
    expect(af(w).realizedGainsYTD).toBeGreaterThan(0);
    expect(af(w).derivs).toHaveLength(0);
  });
  it('marginalkrav stänger korta optioner före aktier', () => {
    let w = applyAction(base, { type: 'order', accountId: 'p-af', companyId: volvo.id, cls: volvo.shareClasses.find((s) => s.listed)!.cls, qty: 5000 }).world;
    w = act(w, 'p-af', callKey, -20).world;
    expect(af(w).derivs).toHaveLength(1);
    w = { ...w, companies: w.companies.map((c) => (c.id === volvo.id ? { ...c, price: c.price * 3 } : c)), accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: 0, loanSEK: 1e6 } : a)) };
    expect(accountMargin(w, af(w)).call).toBe(true);
    const fixed = forceLiquidateAll(w, af(w));
    expect(fixed.derivs).toHaveLength(0);
    expect(Number.isFinite(fixed.cashSEK)).toBe(true);
  });
  it('dagssteget förbi förfall tar bort positionen', () => {
    let w = act(base, 'p-af', callKey, 1).world;
    for (let i = 0; i <= exp; i++) w = stepDay(w);
    expect(af(w).derivs).toHaveLength(0);
  });
});
