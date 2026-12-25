import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { expiries, strikes, optionKey, indexLevel } from '../../src/engine/instruments/options';
import { settleExpiries, forceLiquidateAll, accountMargin, OPTION_CONTRACT } from '../../src/engine/instruments/trading';
import { migrateWorld } from '../../src/save/migrate';
import type { World } from '../../src/engine/types';

const cfg = { mode: 'sandlåda' as const, seed: 21, startCapitalSEK: 1e8, aiCount: 1 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES);

describe('granskningsfynd etapp 4', () => {
  it('uppsagt lån drivs in genom att sälja aktier efter fristen', () => {
    const volvo = base.companies.find((c) => c.id === 'se-volv')!;
    let w: World = { ...base, accounts: base.accounts.map((a) => (a.ownerId === 'ai1' ? { ...a, cashSEK: 0, loanSEK: 5e7, loanCallDeadline: base.day, positions: [{ companyId: volvo.id, cls: 'B', qty: 1_000_000, avgCost: 1 }] } : a)) };
    const ai = w.accounts.find((a) => a.ownerId === 'ai1')!;
    expect(accountMargin(w, ai).call).toBe(true);
    const fixed = forceLiquidateAll(w, ai);
    expect(fixed.loanSEK).toBeLessThan(ai.loanSEK);
    expect(fixed.positions[0].qty).toBeLessThan(1_000_000);
  });
  it('lösen på ISK avräknas kontant: ingen blankning och inget lån', () => {
    const volvo = base.companies.find((c) => c.id === 'se-volv')!;
    const exp = expiries(base.day)[0], k = strikes(volvo.price)[4];
    let w: World = { ...base, accounts: base.accounts.map((a) => (a.id === 'p-isk' ? { ...a, cashSEK: 1e6 } : a)) };
    w = applyAction(w, { type: 'deriv', accountId: 'p-isk', key: optionKey(volvo.id, false, k, exp), qty: 2 }).world;
    w = applyAction(w, { type: 'deriv', accountId: 'p-isk', key: optionKey(volvo.id, true, k, exp), qty: 0 + 1 }).world;
    const cash0 = w.accounts.find((a) => a.id === 'p-isk')!.cashSEK;
    w = { ...w, day: exp, companies: w.companies.map((c) => (c.id === volvo.id ? { ...c, price: k * 0.7 } : c)) };
    w = settleExpiries(w).world;
    const isk = w.accounts.find((a) => a.id === 'p-isk')!;
    expect(isk.positions.filter((p) => p.qty < 0)).toHaveLength(0);
    expect(isk.cashSEK - cash0).toBeCloseTo(2 * OPTION_CONTRACT * k * 0.3, 0);
    expect(isk.loanSEK).toBe(0);
  });
  it('NORDENINDEX har en fast bas även när historiken kapas', () => {
    const lvl = indexLevel(base);
    const trimmed: World = { ...base, indexHistory: [base.indexHistory[0] * 0.5, ...base.indexHistory.slice(1)] };
    expect(indexLevel({ ...trimmed, indexHistory: trimmed.indexHistory.slice(1).concat(base.indexHistory.at(-1)!) })).toBeCloseTo(lvl, 6);
    const m = migrateWorld({ ...base, version: 2 as never, indexBase: undefined });
    expect(m.indexBase).toBe(base.indexHistory[0]);
  });
});
