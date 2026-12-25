import { describe, it, expect } from 'vitest';
import { applyAction, stepDay } from '../../src/engine/world';
import { serviceTax, ceoBonusSEK } from '../../src/engine/capital/ceo';
import { parseOptionKey } from '../../src/engine/instruments/options';
import { initCompany } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function setup(): World {
  const c: CompanyState = { ...initCompany(seed()), controllerId: 'p' };
  const me = { ...newAccount('p-af', 'p', 'AF', 1e8), positions: [{ companyId: c.id, cls: 'A', qty: 10_000_000, avgCost: 100 }] };
  const w = makeWorld([c], [me]);
  w.players = [{ id: 'p', name: 'Christer', isHuman: true, color: '#f00' }];
  return w;
}
const appoint = (w: World, bonusPct = 0) => applyAction(w, { type: 'corp', actor: 'p', companyId: w.companies[0].id, op: { kind: 'appointSelf', salarySEK: 2e6, bonusPct, optionsPct: 0.01 } });

describe('spelaren som VD', () => {
  it('tjänsteskatt 32 % upp till brytpunkten och 52 % över', () => {
    expect(serviceTax(500_000)).toBeCloseTo(160_000, 0);
    expect(serviceTax(2e6)).toBeCloseTo(0.32 * 643_100 + 0.52 * (2e6 - 643_100), 0);
  });
  it('utnämning ger VD-roll och personaloptioner på tre år', () => {
    const r = appoint(setup());
    expect(r.error).toBeUndefined();
    const c = r.world.companies[0];
    expect(c.ceoIsPlayer).toBe('p');
    expect(c.ceo.name).toBe('Christer');
    const opt = r.world.accounts[0].derivs.find((d) => d.kind === 'option')!;
    const o = parseOptionKey(opt.key)!;
    expect(o.call).toBe(true);
    expect(o.expiryDay - r.world.day).toBeGreaterThan(252 * 2.5);
    expect(opt.qty).toBeGreaterThan(0);
  });
  it('lön efter skatt betalas vid årsskiftet', () => {
    let w = appoint(setup()).world;
    w = { ...w, day: 251 };
    const cash0 = w.accounts[0].cashSEK;
    w = stepDay(w);
    expect(w.accounts[0].cashSEK - cash0).toBeGreaterThan(2e6 - serviceTax(2e6) - 1e6);
    expect(w.news.some((n) => n.title.includes('VD-lön'))).toBe(true);
  });
  it('bonus bara vid förbättrat resultat och högst tre årslöner', () => {
    const c = setup().companies[0];
    const pay = { salarySEK: 2e6, bonusPct: 0.01, startEbit: c.ttmEbit };
    expect(ceoBonusSEK({ ...c, ttmEbit: c.ttmEbit * 0.9 }, pay, setup().macro)).toBe(0);
    expect(ceoBonusSEK({ ...c, ttmEbit: c.ttmEbit * 1.1 }, pay, setup().macro)).toBeGreaterThan(0);
    expect(ceoBonusSEK({ ...c, ttmEbit: c.ttmEbit * 100 }, pay, setup().macro)).toBe(6e6);
  });
  it('näringsförbud hindrar utnämning och styrelseåtgärder', () => {
    const w = setup();
    w.players[0].banUntilDay = w.day + 100;
    expect(appoint(w).error).toMatch(/näringsförbud/);
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: w.companies[0].id, op: { kind: 'rdBudget', pct: 0.05 } }).error).toMatch(/näringsförbud/);
  });
});
