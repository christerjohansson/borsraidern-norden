import { describe, it, expect } from 'vitest';
import { applyAction } from '../../src/engine/world';
import { marketShare, openCaseIfNeeded, decideCase, enforceCases } from '../../src/engine/capital/antitrust';
import { initCompany, totalShares } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function setup(antitrust = true): World {
  const a: CompanyState = { ...initCompany(seed({ id: 'se-a', name: 'Alfa AB', ticker: 'ALFA', revenue: 6e9 })), controllerId: 'p' };
  const b: CompanyState = { ...initCompany(seed({ id: 'se-b', name: 'Beta AB', ticker: 'BETA', revenue: 3e9 })), controllerId: 'p' };
  const c: CompanyState = initCompany(seed({ id: 'se-c', name: 'Gamma AB', ticker: 'GAMM', revenue: 5e9 }));
  const full = (x: CompanyState) => x.shareClasses.map((s) => ({ companyId: x.id, cls: s.cls, qty: Math.ceil(s.shares * 0.6), avgCost: 1 }));
  const me = { ...newAccount('p-af', 'p', 'AF', 1e9), positions: [...full(a), ...full(b)] };
  const w = makeWorld([a, b, c], [me]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }];
  w.config = { ...w.config, antitrust };
  return w;
}

describe('konkurrensprövning', () => {
  it('räknar omsättningsandel i bransch och land', () => {
    expect(marketShare(setup(), 'p', 'verkstad', 'SE')).toBeCloseTo(9 / 14, 3);
  });
  it('öppnar ärende när andelen överstiger 40 %, inte när prövningen är avstängd', () => {
    expect(openCaseIfNeeded(setup(), 'p', 'se-b').antitrustCases).toHaveLength(1);
    expect(openCaseIfNeeded(setup(false), 'p', 'se-b').antitrustCases).toHaveLength(0);
  });
  it('under utredningen får köparen inte styra bolaget', () => {
    const w = openCaseIfNeeded(setup(), 'p', 'se-b');
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: 'se-b', op: { kind: 'rdBudget', pct: 0.05 } }).error).toMatch(/Konkurrensverket/);
    const ok = decideCase(w, w.antitrustCases[0].id, 'godkänt');
    expect(ok.antitrustCases[0].status).toBe('godkänt');
    expect(applyAction(ok, { type: 'corp', actor: 'p', companyId: 'se-b', op: { kind: 'rdBudget', pct: 0.05 } }).error).toBeUndefined();
  });
  it('förbud tvingar fram nedförsäljning under 30 % efter fristen', () => {
    let w = openCaseIfNeeded(setup(), 'p', 'se-b');
    w = decideCase(w, w.antitrustCases[0].id, 'förbud');
    const deadline = w.antitrustCases[0].divestDeadline!;
    w = enforceCases({ ...w, day: deadline });
    const b = w.companies.find((x) => x.id === 'se-b')!;
    const held = w.accounts[0].positions.filter((p) => p.companyId === 'se-b').reduce((s, p) => s + p.qty, 0);
    expect(held / totalShares(b)).toBeLessThan(0.3);
    expect(w.accounts[0].cashSEK).toBeGreaterThan(1e9);
  });
});
