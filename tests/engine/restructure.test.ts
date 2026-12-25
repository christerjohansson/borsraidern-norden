import { describe, it, expect } from 'vitest';
import { applyAction } from '../../src/engine/world';
import { initCompany, totalShares } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import { toSEK } from '../../src/engine/money';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function setup(): World {
  const c: CompanyState = { ...initCompany(seed()), controllerId: 'p' };
  const me = { ...newAccount('p-af', 'p', 'AF', 1e9), positions: [{ companyId: c.id, cls: 'A', qty: 10_000_000, avgCost: 100 }] };
  const other = { ...newAccount('o-af', 'o', 'AF', 0), positions: [{ companyId: c.id, cls: 'B', qty: 9_000_000, avgCost: 80 }] };
  const w = makeWorld([c], [me, other]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }, { id: 'o', name: 'Övrig', isHuman: false, color: '#0f0' }];
  return w;
}
const value = (w: World, id: string) => { const a = w.accounts.find((x) => x.id === id)!; return a.cashSEK + a.positions.reduce((s, p) => { const c = w.companies.find((x) => x.id === p.companyId)!; return s + toSEK(p.qty * c.price, c.currency, w.macro); }, 0); };

describe('avknoppning', () => {
  it('skapar ett nytt noterat bolag, delar ut aktierna och behåller ägarnas värde', () => {
    const w = setup();
    const c = w.companies[0];
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'spinOff', share: 0.3, name: 'Testdelen AB' } });
    expect(r.error).toBeUndefined();
    const spin = r.world.companies.find((x) => x.name === 'Testdelen AB')!;
    expect(spin.status).toBe('listed');
    expect(spin.controllerId).toBe('p');
    expect(totalShares(spin)).toBe(totalShares(c));
    expect(r.world.accounts[1].positions.find((p) => p.companyId === spin.id)!.qty).toBe(9_000_000);
    expect(value(r.world, 'o-af')).toBeCloseTo(value(w, 'o-af'), -3);
    expect(r.world.companies[0].ttmRevenue).toBeCloseTo(c.ttmRevenue * 0.7, 0);
  });
  it('kräver kontroll och rimlig andel', () => {
    const w = setup();
    expect(applyAction(w, { type: 'corp', actor: 'o', companyId: w.companies[0].id, op: { kind: 'spinOff', share: 0.3, name: 'X' } }).error).toMatch(/kontrollerar inte/);
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: w.companies[0].id, op: { kind: 'spinOff', share: 0.8, name: 'X' } }).error).toMatch(/10 och 50 %/);
  });
});

describe('likvidation', () => {
  it('säljer tillgångarna, betalar skulden och delar ut resten', () => {
    const w = setup();
    const c = w.companies[0];
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'liquidate' } });
    expect(r.error).toBeUndefined();
    const after = r.world.companies[0];
    expect(after.status).toBe('bankrupt');
    expect(after.liquidated).toBe(true);
    const perShare = Math.max(0, 0.85 * (c.equity + c.debt) - c.debt) / totalShares(c);
    expect(r.world.accounts[1].cashSEK).toBeCloseTo(9_000_000 * perShare, -2);
    expect(r.world.accounts.every((a) => !a.positions.some((p) => p.companyId === c.id))).toBe(true);
  });
});
