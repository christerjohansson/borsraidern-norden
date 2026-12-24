import { describe, it, expect } from 'vitest';
import { createWorld, stepDay, applyAction } from '../../src/engine/world';
import { forceLiquidate, marginStatus, newAccount } from '../../src/engine/accounts';
import { squeezeOut } from '../../src/engine/takeover';
import { initCompany, totalShares } from '../../src/engine/company';
import { ALL_COMPANIES } from '../../src/data/companies';
import { initialMacro } from '../../src/engine/macro';
import type { World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

const base = () => createWorld({ mode: 'sandlåda', seed: 5, startCapitalSEK: 5e10, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.filter((c) => c.country === 'SE').slice(60, 90));

describe('granskningsfynd', () => {
  it('#1 fullföljt frivilligt bud skapar ingen ny budplikt och inga upprepade bud', () => {
    let w: World = base();
    const c = [...w.companies].filter((x) => x.shareClasses.length === 1).sort((x, y) => x.marketCap - y.marketCap)[0];
    const cls = c.shareClasses[0].cls;
    // Ge spelaren 25 % direkt
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [{ companyId: c.id, cls, qty: Math.floor(totalShares(c) * 0.25), avgCost: c.price }] } : a)) };
    const r = applyAction(w, { type: 'offer', offer: { bidder: 'p', accountId: 'p-af', companyId: c.id, pricePerShare: c.price * 1.25, consideration: 'kontant', minAcceptance: 0.5, durationDays: 15 } });
    expect(r.error).toBeUndefined();
    w = r.world;
    for (let i = 0; i < 80; i++) w = stepDay(w);
    expect(w.offers.find((o) => o.companyId === c.id)!.status).toBe('fullföljd');
    expect(w.pendingMandatory.filter((p) => p.owner === 'p')).toHaveLength(0);
    expect(w.offers.filter((o) => o.companyId === c.id && o.bidder === 'p')).toHaveLength(1);
  });
  it('#2 tvångsinlösen utan full kassa bokförs som lån, aldrig negativ kassa', () => {
    const c = initCompany(seed());
    const bidder = { ...newAccount('pa', 'p', 'AF', 1e8), positions: [{ companyId: c.id, cls: 'B', qty: 85_000_000, avgCost: 100 }, { companyId: c.id, cls: 'A', qty: 10_000_000, avgCost: 100 }] };
    let w = makeWorld([c], [bidder]);
    w = squeezeOut(w, 'p', c.id, 100, 'pa'); // 5M aktier à 100 = 500M, kassa 100M
    const a = w.accounts[0];
    expect(a.cashSEK).toBeGreaterThanOrEqual(0);
    expect(a.loanSEK).toBeCloseTo(4e8, 0);
  });
  it('#2 negativ kassa från avgifter blir lån i dagssteget', () => {
    let w = base();
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: -1e6 } : a)) };
    w = stepDay(w);
    const a = w.accounts.find((x) => x.id === 'p-af')!;
    expect(a.cashSEK).toBeGreaterThanOrEqual(0);
    expect(a.loanSEK).toBeGreaterThan(9e5);
  });
  it('#5 tvångsförsäljning säljer bara det som behövs, inom dagslikviditeten och med kurspåverkan', () => {
    const m = initialMacro();
    const c = initCompany(seed());
    const acc = { ...newAccount('a', 'p', 'AF', 0), loanSEK: 2.55e9, positions: [{ companyId: c.id, cls: 'B', qty: 50_000_000, avgCost: 100 }] };
    expect(marginStatus(acc, [c], m).call).toBe(true);
    const after = forceLiquidate(acc, [c], m);
    const sold = 50_000_000 - (after.positions[0]?.qty ?? 0);
    expect(sold).toBeGreaterThan(0);
    expect(sold).toBeLessThanOrEqual(Math.floor(c.dailyLiquidity * totalShares(c)));
    expect(after.loanSEK).toBeLessThan(acc.loanSEK);
  });
  it('#5 tvångsförsäljning hoppar över avnoterade bolag', () => {
    const m = initialMacro();
    const c = { ...initCompany(seed()), status: 'delisted' as const };
    const acc = { ...newAccount('a', 'p', 'AF', 0), loanSEK: 1e9, positions: [{ companyId: c.id, cls: 'B', qty: 1_000_000, avgCost: 100 }] };
    const after = forceLiquidate(acc, [c], m);
    expect(after.positions[0].qty).toBe(1_000_000);
  });
});
