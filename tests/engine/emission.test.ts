import { describe, it, expect } from 'vitest';
import { applyAction, stepDay } from '../../src/engine/world';
import { initCompany, totalShares } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import { toSEK } from '../../src/engine/money';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function setup(myA = 10_000_000, otherCash = 0): World {
  const c: CompanyState = { ...initCompany(seed()), controllerId: 'p' };
  const me = { ...newAccount('p-af', 'p', 'AF', 1e10), positions: [{ companyId: c.id, cls: 'A', qty: myA, avgCost: 100 }] };
  const other = { ...newAccount('o-af', 'o', 'AF', otherCash), positions: [{ companyId: c.id, cls: 'B', qty: 9_000_000, avgCost: 100 }] };
  const w = makeWorld([c], [me, other]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }, { id: 'o', name: 'Övrig', isHuman: false, color: '#0f0' }];
  return w;
}
const val = (w: World, id: string) => { const a = w.accounts.find((x) => x.id === id)!; const c = w.companies[0]; return a.cashSEK + a.positions.reduce((s, p) => s + toSEK(p.qty * c.price, c.currency, w.macro), 0); };
const held = (w: World, id: string) => w.accounts.find((x) => x.id === id)!.positions.reduce((s, p) => s + p.qty, 0);

describe('nyemission', () => {
  it('företrädesemission: fler aktier, mer kassa, tecknare behåller andel och värde', () => {
    const w = setup();
    const c0 = w.companies[0];
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: c0.id, op: { kind: 'rightsIssue', amountLocal: 1e9, discount: 0.3 } });
    expect(r.error).toBeUndefined();
    const c1 = r.world.companies[0];
    expect(totalShares(c1)).toBeGreaterThan(totalShares(c0));
    expect(c1.cash).toBeCloseTo(c0.cash + 1e9, -3);
    expect(held(r.world, 'p-af') / totalShares(c1)).toBeCloseTo(held(w, 'p-af') / totalShares(c0), 4);
    expect(val(r.world, 'p-af')).toBeCloseTo(val(w, 'p-af'), -4);
  });
  it('den som inte kan teckna får ersättning för rätterna och späds ut, utan värdeförlust', () => {
    const w = setup();
    const c0 = w.companies[0];
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: c0.id, op: { kind: 'rightsIssue', amountLocal: 1e9, discount: 0.3 } }).world;
    expect(held(r, 'o-af')).toBe(9_000_000);
    expect(r.accounts.find((a) => a.id === 'o-af')!.cashSEK).toBeGreaterThan(0);
    expect(val(r, 'o-af')).toBeCloseTo(val(w, 'o-af'), -4);
  });
  it('riktad emission kräver två tredjedelar av rösterna', () => {
    const w = setup();
    const c = w.companies[0];
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'directedIssue', amountLocal: 1e8, toAccountId: 'p-af' } }).error).toMatch(/två tredjedelar/);
    const strong = setup(10_000_000, 0);
    strong.accounts[1].positions[0].qty = 1_000_000;
    strong.accounts[0].positions.push({ companyId: c.id, cls: 'B', qty: 40_000_000, avgCost: 100 });
    const r = applyAction(strong, { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'directedIssue', amountLocal: 1e8, toAccountId: 'p-af' } });
    expect(r.error).toBeUndefined();
    expect(held(r.world, 'p-af')).toBeGreaterThan(10_000_000);
  });
  it('räddningsemission förhindrar konkurs i ett bolag utan kontrollägare', () => {
    const w = setup();
    const c = w.companies[0];
    const sick: World = { ...w, day: 62, companies: [{ ...c, controllerId: null, equity: -2e9, cash: -5e8, distressQuarters: 1 }], accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [{ companyId: c.id, cls: 'A', qty: 1_000_000, avgCost: 1 }] } : a)) };
    const after = stepDay(sick);
    expect(after.companies[0].status).toBe('listed');
    expect(after.companies[0].equity).toBeGreaterThan(0);
    expect(after.news.some((n) => /räddningsemission/i.test(n.title))).toBe(true);
  });
});

describe('räddningsemission har gränser', () => {
  it('ett bolag med för stort hål går i konkurs ändå', () => {
    const w = setup();
    const c = w.companies[0];
    const hopeless: World = { ...w, day: 62, companies: [{ ...c, controllerId: null, equity: -2e10, cash: -1e10, distressQuarters: 1 }] };
    expect(stepDay(hopeless).companies[0].status).toBe('bankrupt');
  });
});
