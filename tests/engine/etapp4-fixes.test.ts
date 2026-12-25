import { describe, it, expect } from 'vitest';
import { applyAction } from '../../src/engine/world';
import { initCompany } from '../../src/engine/company';
import { newAccount, placeOrder } from '../../src/engine/accounts';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

describe('rättningar från tidigare granskningar', () => {
  it('näringsbetingad post behåller flaggan när den handlas', () => {
    const c = initCompany(seed());
    const acc = { ...newAccount('h', 'p', 'HOLDING', 1e9), positions: [{ companyId: c.id, cls: 'B', qty: 1_000_000, avgCost: 50, naring: true }] };
    const sold = placeOrder(acc, c, 'B', -1000, makeWorld([c], [acc]).macro, 0).acc;
    expect(sold.positions[0].naring).toBe(true);
    const bought = placeOrder(acc, c, 'B', 1000, makeWorld([c], [acc]).macro, 0).acc;
    expect(bought.positions[0].naring).toBe(true);
  });
  it('återköp räknar om ägarandelar och flaggning', () => {
    const c: CompanyState = { ...initCompany(seed()), controllerId: 'p', cash: 1e10 };
    const totalVotes = 10_000_000 * 10 + 90_000_000;
    const aiQty = Math.floor(totalVotes * 0.04999);
    const me = { ...newAccount('pa', 'p', 'AF', 1e9), positions: [{ companyId: c.id, cls: 'A', qty: 10_000_000, avgCost: 100 }] };
    const ai = { ...newAccount('oa', 'o', 'AF', 0), positions: [{ companyId: c.id, cls: 'B', qty: aiQty, avgCost: 100 }] };
    const w: World = makeWorld([c], [me, ai]);
    w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }, { id: 'o', name: 'Övrig', isHuman: false, color: '#0f0' }];
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'buyback', amountLocal: 1e9 } });
    expect(r.error).toBeUndefined();
    expect(r.world.news.some((n) => n.title.startsWith('Flaggning: Övrig'))).toBe(true);
  });
  it('tvångsinlösen räknar koncernens innehav', () => {
    const parent: CompanyState = { ...initCompany(seed({ id: 'se-parent', name: 'Moder AB', ticker: 'MOD' })), controllerId: 'p' };
    const target = initCompany(seed({ id: 'se-target', name: 'Mål AB', ticker: 'MAL' }));
    const me = { ...newAccount('pa', 'p', 'AF', 1e9), positions: [
      { companyId: parent.id, cls: 'A', qty: 10_000_000, avgCost: 1 },
      { companyId: target.id, cls: 'A', qty: 5_000_000, avgCost: 1 }, { companyId: target.id, cls: 'B', qty: 41_000_000, avgCost: 1 }] };
    const koncern = { ...newAccount('bolag-mod', 'company:se-parent', 'BOLAG', 0), positions: [
      { companyId: target.id, cls: 'A', qty: 5_000_000, avgCost: 1 }, { companyId: target.id, cls: 'B', qty: 41_000_000, avgCost: 1 }] };
    const other = { ...newAccount('oa', 'o', 'AF', 0), positions: [{ companyId: target.id, cls: 'B', qty: 8_000_000, avgCost: 1 }] };
    const w: World = makeWorld([{ ...parent, investAccountId: 'bolag-mod' }, target], [me, koncern, other]);
    const r = applyAction(w, { type: 'squeezeOut', owner: 'p', companyId: target.id });
    expect(r.error).toBeUndefined();
    expect(r.world.accounts.find((a) => a.id === 'oa')!.positions).toHaveLength(0);
    expect(r.world.accounts.find((a) => a.id === 'bolag-mod')!.positions.length).toBeGreaterThan(0);
  });
});
