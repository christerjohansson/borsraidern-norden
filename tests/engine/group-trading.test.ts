import { describe, it, expect } from 'vitest';
import { applyAction, stepDay } from '../../src/engine/world';
import { applyCorp } from '../../src/engine/corporate';
import { initCompany, totalShares } from '../../src/engine/company';
import { fairValuePerShare } from '../../src/engine/pricing';
import { newAccount } from '../../src/engine/accounts';
import { controllersOf } from '../../src/engine/group';
import type { World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

/** Spelaren kontrollerar Moderbolaget (A-aktier) som har ett investeringskonto. Målet är ett annat svenskt bolag. */
function setup(): World {
  const parent = { ...initCompany(seed({ id: 'se-mor', name: 'Moderbolaget AB', ticker: 'MOR' })), controllerId: 'p', cash: 5e10 };
  const target = initCompany(seed({ id: 'se-mal', name: 'Målbolaget AB', ticker: 'MAL', shareClasses: [{ cls: 'Aktie', shares: 100_000_000, votesPerShare: 1, listed: true }] }));
  const me = { ...newAccount('p-af', 'p', 'AF', 1e10), positions: [{ companyId: 'se-mor', cls: 'A', qty: 10_000_000, avgCost: 100 }, { companyId: 'se-mal', cls: 'Aktie', qty: 20_000_000, avgCost: 100 }] };
  let w = makeWorld([parent, target], [me], 10);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }];
  w = applyCorp(w, 'p', 'se-mor', { kind: 'fundInvest', amountLocal: 3e10 }).world;
  return w;
}

describe('koncerner', () => {
  it('innehav via kontrollerat bolag räknas ihop för budplikt', () => {
    let w = setup();
    const inv = w.companies[0].investAccountId!;
    // Bolaget köper 15 % i fyra dagar (likviditet), totalt 20 % + 15 % = 35 %
    for (let i = 0; i < 120 && !w.pendingMandatory.length; i++) {
      const r = applyAction(w, { type: 'order', accountId: inv, companyId: 'se-mal', cls: 'Aktie', qty: 400_000 });
      w = r.error ? stepDay(w) : r.world;
    }
    expect(w.pendingMandatory.some((p) => p.owner === 'p' && p.companyId === 'se-mal')).toBe(true);
  });
  it('bolagets investeringskonto kan lägga bud och målet blir del av koncernen', () => {
    let w = setup();
    const inv = w.companies[0].investAccountId!;
    const r = applyAction(w, { type: 'offer', offer: { bidder: 'company:se-mor', accountId: inv, companyId: 'se-mal', pricePerShare: 150, consideration: 'kontant', minAcceptance: 0.5, durationDays: 15 } });
    expect(r.error).toBeUndefined();
    w = r.world;
    for (let i = 0; i < 20; i++) w = stepDay(w);
    expect(w.offers[0].status).toBe('fullföljd');
    expect(controllersOf(w)['se-mal']).toBe('p');
  });
  it('flytt av kassa till investeringskontot sänker inte verkligt värde', () => {
    const parent = { ...initCompany(seed({ id: 'se-mor' })), controllerId: 'p', cash: 5e9 };
    const me = { ...newAccount('p-af', 'p', 'AF', 0), positions: [{ companyId: 'se-mor', cls: 'A', qty: 10_000_000, avgCost: 100 }] };
    const w = makeWorld([parent], [me]);
    const before = fairValuePerShare(w.companies[0], w.macro);
    const after = applyCorp(w, 'p', 'se-mor', { kind: 'fundInvest', amountLocal: 2e9 }).world;
    expect(Math.abs(fairValuePerShare(after.companies[0], after.macro) / before - 1)).toBeLessThan(0.01);
    void totalShares;
  });
});

describe('avnoterade dotterbolag', () => {
  it('värderas efter verkligt värde så att förbättringar syns i ägarens förmögenhet', () => {
    const c = { ...initCompany(seed({ id: 'se-dot' })), status: 'delisted' as const, controllerId: 'p' };
    const me = { ...newAccount('p-af', 'p', 'AF', 0), positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: s.shares, avgCost: c.price })) };
    let w = makeWorld([c], [me], 10);
    w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }];
    w = { ...w, companies: w.companies.map((x) => ({ ...x, ttmEbit: x.ttmEbit * 2 })) };
    const before = w.companies[0].price;
    for (let i = 0; i < 60; i++) w = stepDay(w);
    expect(w.companies[0].price).toBeGreaterThan(before * 1.3);
  });
});
