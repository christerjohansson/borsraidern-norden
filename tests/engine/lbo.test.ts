import { describe, it, expect } from 'vitest';
import { applyAction } from '../../src/engine/world';
import { pushDownDebt, maxLboLoanSEK, settleLboLoans } from '../../src/engine/capital/lbo';
import { netWorthSEK } from '../../src/engine/world';
import { initCompany } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function setup(cash: number): World {
  const c: CompanyState = initCompany(seed({ marketCap: 2e9, revenue: 4e9, ebit: 5e8 }));
  const me = { ...newAccount('p-af', 'p', 'AF', cash) };
  const w = makeWorld([c], [me]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }];
  return w;
}
const offer = (w: World, financing: 'kassa' | 'lbo') => applyAction(w, { type: 'offer', offer: { bidder: 'p', accountId: 'p-af', companyId: w.companies[0].id, pricePerShare: w.companies[0].price * 1.3, consideration: 'kontant', minAcceptance: 0.9, financing } });

describe('LBO', () => {
  it('utan lån saknas finansiering', () => {
    expect(offer(setup(1e8), 'kassa').error).toMatch(/saknar finansiering/);
  });
  it('förvärvslån upp till 5 × rörelseresultatet', () => {
    const w = setup(1e8);
    expect(maxLboLoanSEK(w, w.companies[0])).toBeCloseTo(5 * w.companies[0].ttmEbit, -3);
    const r = offer(w, 'lbo');
    expect(r.error).toBeUndefined();
    const acc = r.world.accounts[0];
    expect(acc.acquisitionLoanSEK).toBeGreaterThan(0);
    expect(acc.loanSEK).toBe(0);
    expect(r.world.offers[0].lboLoanSEK).toBeCloseTo(acc.acquisitionLoanSEK!, 0);
  });
  it('för stort lån nekas', () => {
    const w = setup(0);
    const big = { ...w, companies: [{ ...w.companies[0], ttmEbit: 1e7 }] };
    expect(offer(big, 'lbo').error).toMatch(/5 × målbolagets rörelseresultat/);
  });
  it('efter tvångsinlösen flyttas lånet ned i målbolaget; annars ligger det kvar', () => {
    const w = offer(setup(1e8), 'lbo').world;
    const o = w.offers[0], c = w.companies[0];
    const notYet = pushDownDebt(w, o.id);
    expect(notYet.accounts[0].acquisitionLoanSEK).toBe(w.accounts[0].acquisitionLoanSEK);
    const owned: World = { ...w, offers: w.offers.map((x) => ({ ...x, status: 'fullföljd' as const })), companies: [{ ...c, status: 'delisted', controllerId: 'p' }],
      accounts: w.accounts.map((a) => ({ ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: s.shares, avgCost: 1 })) })) };
    const done = pushDownDebt(owned, o.id);
    expect(done.accounts[0].acquisitionLoanSEK).toBeCloseTo(0, 0);
    expect(done.companies[0].debt).toBeCloseTo(c.debt + o.lboLoanSEK!, -2);
    expect(done.offers[0].lboPushed).toBe(true);
    expect(pushDownDebt(done, o.id)).toBe(done);
  });
});

describe('LBO som misslyckas', () => {
  it('förvärvslånet blir ett vanligt lån och nettoförmögenheten påverkas inte av lånet', () => {
    const w0 = setup(1e8);
    const w = offer(w0, 'lbo').world;
    expect(netWorthSEK(w, 'p')).toBeCloseTo(netWorthSEK(w0, 'p'), 0);
    const failed = settleLboLoans({ ...w, offers: w.offers.map((x) => ({ ...x, status: 'misslyckad' as const })) });
    expect(failed.accounts[0].acquisitionLoanSEK ?? 0).toBe(0);
    expect(failed.accounts[0].loanSEK).toBeCloseTo(w.offers[0].lboLoanSEK!, 0);
  });
});
