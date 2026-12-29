import { describe, it, expect } from 'vitest';
import { handleMessage, initialState, buildView } from '../../src/worker/protocol';
import { migrateWorld } from '../../src/save/migrate';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' };
const seeds = ALL_COMPANIES.filter((c) => c.country === 'SE').slice(100, 110);

function v1(): World {
  const w = createWorld(cfg, seeds) as unknown as Record<string, unknown>;
  const companies = (w.companies as Record<string, unknown>[]).map(({ policy, ceo, rdStock, brandStock, restructuring, investAccountId, investValueLocal, lastCostProgramDay, ...rest }) => rest);
  const accounts = (w.accounts as Record<string, unknown>[]).map(({ taxableYTD, ...rest }) => rest);
  return { ...w, version: 1, companies, accounts } as unknown as World;
}

describe('etapp 2 – protokoll och sparversion', () => {
  it('migrerar v1-värld till v2 med standardpolicy', () => {
    const m = migrateWorld(v1());
    expect(m.version).toBe(7);
    expect(m.companies[0].policy.rdPct).toBeGreaterThanOrEqual(0);
    expect(m.companies[0].ceo.name).toBeTruthy();
    expect(m.accounts[0].taxableYTD).toBe(0);
  });
  it('load av v1-värld fungerar', () => {
    const r = handleMessage(initialState(seeds), { t: 'load', world: v1() });
    expect(r.out[0].t).toBe('snapshot');
    expect(r.state.world?.version).toBe(7);
  });
  it('styrelserummet visar bara kontrollerade bolag och koncernkonton listas', () => {
    let w = createWorld(cfg, seeds);
    const c = w.companies[0];
    w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)),
      accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.filter((s) => s.listed).map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.floor(s.shares * 0.8), avgCost: 1 })) } : a)) };
    const v = buildView(w, 0);
    expect(v.boardroom.map((b) => b.companyId)).toEqual([c.id]);
    const s = handleMessage({ ...initialState(seeds), world: w }, { t: 'action', a: { type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'fundInvest', amountLocal: 1e6 } } });
    expect(s.out[0].t).toBe('snapshot');
    if (s.out[0].t === 'snapshot') expect(s.out[0].view.myAccounts.some((a) => a.type === 'BOLAG' && a.label.includes(c.name))).toBe(true);
    const bad = handleMessage({ ...initialState(seeds), world: w }, { t: 'action', a: { type: 'corp', actor: 'p', companyId: w.companies[1].id, op: { kind: 'rdBudget', pct: 0.1 } } });
    expect(bad.out[0].t).toBe('error');
  });
});
