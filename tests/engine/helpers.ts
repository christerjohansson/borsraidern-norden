import type { CompanySeed, MacroState } from '../../src/engine/types';
import { initialMacro } from '../../src/engine/macro';

export function seed(over: Partial<CompanySeed> = {}): CompanySeed {
  return {
    id: 'se-test', name: 'Testbolaget AB', ticker: 'TEST', country: 'SE', list: 'Large', sector: 'verkstad', currency: 'SEK',
    shareClasses: [{ cls: 'A', shares: 10_000_000, votesPerShare: 10, listed: true }, { cls: 'B', shares: 90_000_000, votesPerShare: 1, listed: true }],
    marketCap: 10e9, revenue: 8e9, ebit: 1e9, netDebt: 1e9, dividendPerShare: 3, dataQuality: 'fiktiv', ...over,
  };
}

export function macroWith(gdp: number, rate = 0.02): MacroState {
  const m = initialMacro();
  for (const c of Object.values(m.perCountry)) { c.gdpGrowth = gdp; c.policyRate = rate; }
  return m;
}

import type { Account, CompanyState, World } from '../../src/engine/types';
export function makeWorld(companies: CompanyState[], accounts: Account[], day = 100): World {
  return {
    version: 1, day,
    config: { mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' },
    rngState: 1, macro: initialMacro(), companies, holdings: [], accounts,
    players: accounts.map((a) => ({ id: a.ownerId, name: a.ownerId, isHuman: a.ownerId === 'p', color: '#f00' })),
    offers: [], news: [], status: 'pågår', continuedAfterGoal: false, pendingMandatory: [], filledToday: {}, flowToday: {}, indexHistory: [], nextId: 1,
    bonds: [], funds: [], startups: [], ipos: [], antitrustCases: [], dilemmas: [],
  };
}
