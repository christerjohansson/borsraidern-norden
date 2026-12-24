import { describe, it, expect } from 'vitest';
import { applyCorp } from '../../src/engine/corporate';
import { initCompany, totalShares } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function setup(over: Partial<CompanyState> = {}): World {
  const c: CompanyState = { ...initCompany(seed()), controllerId: 'p', ...over };
  const me = { ...newAccount('pa', 'p', 'AF', 1e9), positions: [{ companyId: c.id, cls: 'A', qty: 10_000_000, avgCost: 100 }] }; // 10M A = 52,6 % röster
  const other = { ...newAccount('oa', 'o', 'AF', 0), positions: [{ companyId: c.id, cls: 'B', qty: 9_000_000, avgCost: 100 }] };
  const w = makeWorld([c], [me, other]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }, { id: 'o', name: 'Övrig', isHuman: false, color: '#0f0' }];
  return w;
}
const co = (w: World) => w.companies[0];

describe('styrelseåtgärder', () => {
  it('kräver kontroll', () => {
    const w = setup({ controllerId: null });
    w.accounts[0].positions = [{ companyId: co(w).id, cls: 'B', qty: 1_000_000, avgCost: 100 }];
    expect(applyCorp(w, 'p', co(w).id, { kind: 'rdBudget', pct: 0.1 }).error).toMatch(/kontrollerar inte/);
  });
  it('nekas när spelaren sålt under 50 %', () => {
    const w = setup();
    w.accounts[0].positions = [{ companyId: co(w).id, cls: 'A', qty: 5_000_000, avgCost: 100 }];
    expect(applyCorp(w, 'p', co(w).id, { kind: 'rdBudget', pct: 0.1 }).error).toMatch(/kontrollerar inte/);
  });
  it('ändrar budgetar och utdelningsandel inom gränser', () => {
    let w = setup();
    w = applyCorp(w, 'p', co(w).id, { kind: 'rdBudget', pct: 0.12 }).world;
    w = applyCorp(w, 'p', co(w).id, { kind: 'marketingBudget', pct: 0.05 }).world;
    w = applyCorp(w, 'p', co(w).id, { kind: 'dividendPolicy', payoutRatio: 0.7 }).world;
    expect(co(w).policy).toMatchObject({ rdPct: 0.12, marketingPct: 0.05, payoutRatio: 0.7 });
    expect(applyCorp(w, 'p', co(w).id, { kind: 'rdBudget', pct: 0.5 }).error).toBeTruthy();
  });
  it('extrautdelning betalas pro rata och sänker kassan', () => {
    const w0 = setup({ cash: 5e9 });
    const r = applyCorp(w0, 'p', co(w0).id, { kind: 'extraDividend', perShare: 10 });
    expect(r.error).toBeUndefined();
    expect(co(r.world).cash).toBeCloseTo(5e9 - 10 * totalShares(co(w0)), 0);
    expect(r.world.accounts[0].cashSEK).toBeCloseTo(1e9 + 10 * 10_000_000, 0);
    expect(r.world.accounts[1].cashSEK).toBeCloseTo(10 * 9_000_000, 0);
    expect(applyCorp(setup({ cash: 1e6 }), 'p', 'se-test', { kind: 'extraDividend', perShare: 10 }).error).toMatch(/kassa/);
  });
  it('återköp makulerar aktier och höjer spelarens andel', () => {
    const w0 = setup({ cash: 5e9 });
    const r = applyCorp(w0, 'p', co(w0).id, { kind: 'buyback', amountLocal: 2e7 });
    expect(r.error).toBeUndefined();
    expect(totalShares(co(r.world))).toBeLessThan(totalShares(co(w0)));
    expect(co(r.world).cash).toBeLessThan(5e9);
    expect(applyCorp(setup({ cash: 1e5 }), 'p', 'se-test', { kind: 'buyback', amountLocal: 2e7 }).error).toMatch(/kassa/);
  });
  it('lån stoppas av kovenanten', () => {
    const w = setup();
    const ebit = co(w).ttmEbit;
    expect(applyCorp(w, 'p', co(w).id, { kind: 'borrow', amountLocal: ebit * 10 }).error).toMatch(/kovenant/i);
    const ok = applyCorp(w, 'p', co(w).id, { kind: 'borrow', amountLocal: ebit * 0.5 });
    expect(ok.error).toBeUndefined();
    expect(co(ok.world).debt).toBeCloseTo(co(w).debt + ebit * 0.5, 0);
  });
  it('avyttring sänker omsättning och höjer kassan', () => {
    const w = setup();
    const r = applyCorp(w, 'p', co(w).id, { kind: 'divest', share: 0.3 });
    expect(co(r.world).ttmRevenue).toBeCloseTo(co(w).ttmRevenue * 0.7, 0);
    expect(co(r.world).cash).toBeGreaterThan(co(w).cash);
  });
  it('VD-byte ändrar VD och kostar avgångsvederlag', () => {
    const w = setup();
    const r = applyCorp(w, 'p', co(w).id, { kind: 'replaceCeo', style: 'stjärna' });
    expect(co(r.world).ceo.name).not.toBe(co(w).ceo.name);
    expect(co(r.world).cash).toBeLessThan(co(w).cash);
  });
  it('kostnadsprogram kostar nu och planerar marginalförbättring', () => {
    const w = setup();
    const r = applyCorp(w, 'p', co(w).id, { kind: 'costProgram', size: 'liten' });
    expect(co(r.world).cash).toBeLessThan(co(w).cash);
    expect(co(r.world).restructuring).toMatchObject({ marginGain: 0.015, startsDay: w.day + 126 });
  });
  it('investeringskonto skapas och finansieras från bolagets kassa', () => {
    const w = setup({ cash: 1e9 });
    const r = applyCorp(w, 'p', co(w).id, { kind: 'fundInvest', amountLocal: 3e8 });
    const acc = r.world.accounts.find((a) => a.ownerId === `company:${co(w).id}`)!;
    expect(acc.type).toBe('BOLAG');
    expect(acc.cashSEK).toBeCloseTo(3e8, 0);
    expect(co(r.world).cash).toBeCloseTo(7e8, 0);
    expect(co(r.world).investAccountId).toBe(acc.id);
    const back = applyCorp(r.world, 'p', co(w).id, { kind: 'withdrawInvest', amountLocal: 1e8 });
    expect(co(back.world).cash).toBeCloseTo(8e8, 0);
  });
});
