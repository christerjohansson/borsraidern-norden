import { describe, it, expect } from 'vitest';
import { autopilotDecisions } from '../../src/engine/corporate';
import { createWorld, stepDay } from '../../src/engine/world';
import { initCompany } from '../../src/engine/company';
import { initialMacro } from '../../src/engine/macro';
import { ALL_COMPANIES } from '../../src/data/companies';
import { seed } from './helpers';

const m = initialMacro();
describe('autopilot', () => {
  it('sänker utdelningen vid hög skuld', () => {
    const c = { ...initCompany(seed()), debt: 10e9, cash: 0 };
    const ops = autopilotDecisions(c, m, 500);
    expect(ops.some((o) => o.kind === 'dividendPolicy' && o.payoutRatio < c.policy.payoutRatio)).toBe(true);
  });
  it('startar högst ett litet kostnadsprogram per år när marginalen är låg', () => {
    const c = { ...initCompany(seed()), ttmEbit: 0.3e9 }; // marginal 3,75 % mot normal 12,5 %
    expect(autopilotDecisions(c, m, 500).some((o) => o.kind === 'costProgram' && o.size === 'liten')).toBe(true);
    expect(autopilotDecisions({ ...c, lastCostProgramDay: 400 }, m, 500).some((o) => o.kind === 'costProgram')).toBe(false);
  });
  it('drar budgetar mot branschnormal', () => {
    const c0 = initCompany(seed());
    const c = { ...c0, policy: { ...c0.policy, rdPct: 0.2 } };
    const op = autopilotDecisions(c, m, 500).find((o) => o.kind === 'rdBudget');
    expect(op && op.kind === 'rdBudget' && op.pct < 0.2 && op.pct > c0.policy.rdPct).toBe(true);
  });
  it('AI-kontrollerade bolag sköts av autopiloten i världen', () => {
    let w = createWorld({ mode: 'sandlåda', seed: 2, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 3));
    const target = w.companies[0];
    w = { ...w, players: [...w.players, { id: 'ai9', name: 'AI', isHuman: false, color: '#0f0' }],
      accounts: [...w.accounts, { id: 'ai9-af', ownerId: 'ai9', type: 'AF', cashSEK: 0, loanSEK: 0, derivs: [], positions: target.shareClasses.filter((s) => s.listed).map((s) => ({ companyId: target.id, cls: s.cls, qty: Math.floor(s.shares * 0.9), avgCost: 1 })), realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0 }],
      companies: w.companies.map((c) => (c.id === target.id ? { ...c, controllerId: 'ai9', policy: { ...c.policy, rdPct: 0.25 } } : c)) };
    for (let i = 0; i < 63; i++) w = stepDay(w);
    expect(w.companies.find((c) => c.id === target.id)!.policy.rdPct).toBeLessThan(0.25);
    expect(w.companies[1].policy).toEqual(createWorld({ mode: 'sandlåda', seed: 2, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 3)).companies[1].policy);
  });
});
