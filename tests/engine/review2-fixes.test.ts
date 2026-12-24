import { describe, it, expect } from 'vitest';
import { applyAction, stepDay } from '../../src/engine/world';
import { applyCorp } from '../../src/engine/corporate';
import { handleMessage, initialState } from '../../src/worker/protocol';
import { initCompany, totalShares } from '../../src/engine/company';
import { fairValuePerShare } from '../../src/engine/pricing';
import { newAccount } from '../../src/engine/accounts';
import { controllersOf } from '../../src/engine/group';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function controlled(over: Partial<CompanyState> = {}, cash = 1e9): World {
  const c = { ...initCompany(seed({ id: 'se-a', name: 'A AB' })), controllerId: 'p', cash, ...over };
  const b = initCompany(seed({ id: 'se-b', name: 'B AB', ticker: 'B', shareClasses: [{ cls: 'Aktie', shares: 100_000_000, votesPerShare: 1, listed: true }] }));
  const me = { ...newAccount('p-af', 'p', 'AF', 1e8), positions: [{ companyId: 'se-a', cls: 'A', qty: 10_000_000, avgCost: 100 }] };
  const w = makeWorld([c, b], [me]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }];
  return w;
}

describe('granskningsfynd etapp 2', () => {
  it('#1 investeringskontot kan inte blanka och värderas med tecken', () => {
    let w = applyCorp(controlled(), 'p', 'se-a', { kind: 'fundInvest', amountLocal: 5e8 }).world;
    const r = applyAction(w, { type: 'order', accountId: 'se-a-invest', companyId: 'se-b', cls: 'Aktie', qty: -100_000 });
    expect(r.error).toMatch(/blanka/i);
    const c = { ...w.companies[0], investValueLocal: -1e8 };
    expect(fairValuePerShare(c, w.macro)).toBeLessThan(fairValuePerShare({ ...c, investValueLocal: 0 }, w.macro));
  });
  it('#2 överföring från holdingbolag utan 3:12-skatt nekas', () => {
    let w = controlled();
    w = applyAction(w, { type: 'foundHolding', name: 'H AB' }).world;
    w = applyAction(w, { type: 'holdingContribution', amountSEK: 1e7 }).world;
    expect(applyAction(w, { type: 'transfer', fromAccountId: 'p-holding', toAccountId: 'p-af', amountSEK: 1e6 }).error).toBeTruthy();
    expect(applyAction(w, { type: 'transfer', fromAccountId: 'p-af', toAccountId: 'p-holding', amountSEK: 1e6 }).error).toBeTruthy();
  });
  it('#3 budplikt via koncern verkställs vid fristen', () => {
    let w = applyCorp(controlled(), 'p', 'se-a', { kind: 'fundInvest', amountLocal: 9e8 }).world;
    // Koncernbolaget äger 31 % av B; spelaren inget direkt. Budplikt utan bud ⇒ tvingat bud från koncernkonto.
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'se-a-invest' ? { ...a, cashSEK: 1e11, positions: [{ companyId: 'se-b', cls: 'Aktie', qty: 31_000_000, avgCost: 100 }] } : a)),
      pendingMandatory: [{ owner: 'p', companyId: 'se-b', deadline: w.day + 1 }] };
    w = stepDay(w);
    expect(w.offers.some((o) => o.companyId === 'se-b' && o.mandatory)).toBe(true);
  });
  it('#3 utan finansiering tvångssäljs koncernens aktier under gränsen', () => {
    let w = applyCorp(controlled(), 'p', 'se-a', { kind: 'fundInvest', amountLocal: 1e6 }).world;
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'se-a-invest' ? { ...a, cashSEK: 0, positions: [{ companyId: 'se-b', cls: 'Aktie', qty: 31_000_000, avgCost: 100 }] } : a.id === 'p-af' ? { ...a, cashSEK: 2e6 } : a)),
      pendingMandatory: [{ owner: 'p', companyId: 'se-b', deadline: w.day + 1 }] };
    w = stepDay(w);
    const q = w.accounts.find((a) => a.id === 'se-a-invest')!.positions.find((p) => p.companyId === 'se-b')?.qty ?? 0;
    expect(q / 100_000_000).toBeLessThan(0.3);
  });
  it('#4 ett koncernbolag får inte köpa aktier i sig självt eller sitt moderbolag', () => {
    let w = applyCorp(controlled(), 'p', 'se-a', { kind: 'fundInvest', amountLocal: 5e8 }).world;
    expect(applyAction(w, { type: 'order', accountId: 'se-a-invest', companyId: 'se-a', cls: 'B', qty: 1000 }).error).toMatch(/egna|moderbolag/);
    // B kontrolleras av A; B:s konto får inte köpa A
    w = { ...w, companies: w.companies.map((c) => (c.id === 'se-b' ? { ...c, controllerId: 'company:se-a', investAccountId: 'se-b-invest' } : c)), accounts: [...w.accounts, newAccount('se-b-invest', 'company:se-b', 'BOLAG', 1e8)] };
    expect(controllersOf(w)['se-b']).toBe('p');
    expect(applyAction(w, { type: 'order', accountId: 'se-b-invest', companyId: 'se-a', cls: 'B', qty: 1000 }).error).toMatch(/egna|moderbolag/);
  });
  it('#5 avyttring betalas efter bolagets egen värdering och har karenstid', () => {
    const w = controlled();
    const c = w.companies[0];
    const before = fairValuePerShare(c, w.macro) * totalShares(c);
    const r = applyCorp(w, 'p', 'se-a', { kind: 'divest', share: 0.5 });
    const after = fairValuePerShare(r.world.companies[0], r.world.macro) * totalShares(r.world.companies[0]);
    expect(after).toBeLessThanOrEqual(before * 1.001);
    expect(applyCorp(r.world, 'p', 'se-a', { kind: 'divest', share: 0.2 }).error).toMatch(/år/);
  });
  it('#6 kostnadsprogram kräver kassa, har karenstid och staplas inte', () => {
    expect(applyCorp(controlled({}, 1e6), 'p', 'se-a', { kind: 'costProgram', size: 'stor' }).error).toMatch(/kassa/);
    const r = applyCorp(controlled(), 'p', 'se-a', { kind: 'costProgram', size: 'liten' });
    expect(applyCorp(r.world, 'p', 'se-a', { kind: 'costProgram', size: 'liten' }).error).toMatch(/år/);
    const later = { ...r.world, day: r.world.day + 300 };
    const r2 = applyCorp(later, 'p', 'se-a', { kind: 'costProgram', size: 'liten' });
    expect(r2.world.companies[0].restructuring!.marginGain).toBeCloseTo(0.015, 5);
  });
  it('återköp med ogiltigt belopp nekas', () => {
    expect(applyCorp(controlled(), 'p', 'se-a', { kind: 'buyback', amountLocal: Number.NaN }).error).toBeTruthy();
  });
  it('koncernkonto kan inte användas av spelaren efter förlorad kontroll', () => {
    let w = applyCorp(controlled(), 'p', 'se-a', { kind: 'fundInvest', amountLocal: 5e8 }).world;
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [] } : a)), companies: w.companies.map((c) => (c.id === 'se-a' ? { ...c, controllerId: null } : c)) };
    const r = handleMessage({ ...initialState([]), world: w }, { t: 'action', a: { type: 'order', accountId: 'se-a-invest', companyId: 'se-b', cls: 'Aktie', qty: 100 } });
    expect(r.out[0].t).toBe('error');
  });
});
