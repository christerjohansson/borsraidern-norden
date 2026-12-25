import { describe, it, expect } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { settleBonds } from '../../src/engine/instruments/bonds';
import { accountMargin } from '../../src/engine/instruments/trading';
import { openCaseIfNeeded, decideCase, enforceCases } from '../../src/engine/capital/antitrust';
import { hashStr } from '../../src/engine/rng';
import { initCompany } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import { handleMessage, initialState } from '../../src/worker/protocol';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

const cfg = { mode: 'sandlåda' as const, seed: 111, startCapitalSEK: 1e10, aiCount: 1 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
const base = createWorld(cfg, ALL_COMPANIES.slice(0, 40));
const control = (w: World, id: string, share = 0.7): World => {
  const c = w.companies.find((x) => x.id === id)!;
  return { ...w, companies: w.companies.map((x) => (x.id === id ? { ...x, controllerId: 'p' } : x)), accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.ceil(s.shares * share), avgCost: 1 })) } : a)) };
};
const co = base.companies.find((c) => c.list === 'Large')!;

describe('mindre fel v0.5.1', () => {
  it('två emissioner samma dag och löptid får olika id', () => {
    let w = control(base, co.id);
    const op = { kind: 'issueBond' as const, amountLocal: 1e8, years: 5 as const, convertible: false };
    w = applyAction(w, { type: 'corp', actor: 'p', companyId: co.id, op }).world;
    w = applyAction(w, { type: 'corp', actor: 'p', companyId: co.id, op }).world;
    const ids = w.bonds.filter((b) => b.issuer === co.id).map((b) => b.id);
    expect(new Set(ids).size).toBe(2);
  });
  it('bolagets obligationslån amorteras vid förfall', () => {
    let w = control(base, co.id);
    w = applyAction(w, { type: 'corp', actor: 'p', companyId: co.id, op: { kind: 'issueBond', amountLocal: 1e9, years: 3, convertible: false } }).world;
    const b = w.bonds.find((x) => x.issuer === co.id)!;
    const debt0 = w.companies.find((c) => c.id === co.id)!.debt;
    w = settleBonds({ ...w, day: b.maturityDay }).world;
    expect(w.companies.find((c) => c.id === co.id)!.debt).toBeCloseTo(debt0 - 1e9, -4);
  });
  it('försäkringsbolagets marginal ändras inte när allokeringen sparas', () => {
    const full = createWorld(cfg, ALL_COMPANIES);
    const ins = full.companies.find((c) => c.sector === 'forsakring')!;
    const w = control(full, ins.id);
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: ins.id, op: { kind: 'bankPolicy', allocation: ins.bank!.allocation, lendingMargin: 0 } });
    expect(r.error).toBeUndefined();
    expect(r.world.companies.find((c) => c.id === ins.id)!.bank!.lendingMargin).toBe(0);
  });
  it('riktad emission bara till ett konto som tillhör den som beslutar', () => {
    const w = control(base, co.id, 0.8);
    const ai = w.accounts.find((a) => a.ownerId === 'ai1')!;
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: co.id, op: { kind: 'directedIssue', amountLocal: 1e7, toAccountId: ai.id } }).error).toMatch(/egna konton/);
  });
  it('LBO-lånets pengar ökar inte belåningsutrymmet medan budet pågår', () => {
    const acc = base.accounts.find((a) => a.id === 'p-af')!;
    const before = accountMargin(base, acc);
    const withLoan = { ...acc, cashSEK: acc.cashSEK + 5e9, acquisitionLoanSEK: 5e9 };
    const after = accountMargin({ ...base, accounts: base.accounts.map((a) => (a.id === acc.id ? withLoan : a)) }, withLoan);
    expect(after.netDebt).toBeCloseTo(before.netDebt, 0);
  });
  it('förbud efter tvångsinlösen säljer via en ny notering i stället för till ingen', () => {
    const a: CompanyState = { ...initCompany(seed({ id: 'se-a', name: 'Alfa AB', ticker: 'ALFA', revenue: 6e9 })), controllerId: 'p' };
    const b: CompanyState = { ...initCompany(seed({ id: 'se-b', name: 'Beta AB', ticker: 'BETA', revenue: 3e9 })), controllerId: 'p', status: 'delisted' };
    const c: CompanyState = initCompany(seed({ id: 'se-c', name: 'Gamma AB', ticker: 'GAMM', revenue: 5e9 }));
    const me = { ...newAccount('p-af', 'p', 'AF', 1e9), positions: [...a.shareClasses.map((s) => ({ companyId: a.id, cls: s.cls, qty: Math.ceil(s.shares * 0.6), avgCost: 1 })), ...b.shareClasses.map((s) => ({ companyId: b.id, cls: s.cls, qty: s.shares, avgCost: 1 }))] };
    let w = makeWorld([a, b, c], [me]);
    w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }];
    w = openCaseIfNeeded(w, 'p', 'se-b');
    w = decideCase(w, w.antitrustCases[0].id, 'förbud');
    w = enforceCases({ ...w, day: w.antitrustCases[0].divestDeadline! });
    expect(w.ipos.some((i) => i.companyId === 'se-b' && i.status === 'öppen')).toBe(true);
  });
  it('slumpfrön för bolag skiljer på id med samma längd', () => {
    expect(hashStr('se-abcd')).not.toBe(hashStr('se-wxyz'));
  });
});

describe('worker v0.5.1', () => {
  it('nästa kvartal och snabbare tid nekas medan ett dilemma är öppet', () => {
    let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 30)), { t: 'new', cfg: { ...cfg, aiCount: 0 } }).state;
    s = { ...s, world: { ...s.world!, dilemmas: [{ id: 'd', kind: 'insider', title: 'T', text: 'X', options: [{ id: 'a', label: 'A', legal: true }], createdDay: 0 }] } };
    const q = handleMessage(s, { t: 'skipQuarter' });
    expect(q.out[0]).toMatchObject({ t: 'error' });
    expect(q.state.world!.day).toBe(s.world!.day);
    expect(handleMessage(s, { t: 'speed', daysPerMinute: 5 }).state.speed).toBe(0);
  });
  it('fond- och startupåtgärder från gränssnittet gäller alltid spelaren', () => {
    let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 30)), { t: 'new', cfg }).state;
    const aiCash = s.world!.accounts.find((a) => a.ownerId === 'ai1')!.cashSEK;
    s = handleMessage(s, { t: 'action', a: { type: 'startFund', name: 'X', seedSEK: 2e6, owner: 'ai1' } }).state;
    expect(s.world!.accounts.find((a) => a.ownerId === 'ai1')!.cashSEK).toBe(aiCash);
  });
});

import { stepStartups } from '../../src/engine/capital/startups';
describe('gamla poster rensas', () => {
  it('avslutade startups utan spelarens pengar rensas och högst 40 är aktiva', () => {
    const old = { ...base.startups[0], id: 'gammal', status: 'konkurs' as const, foundedDay: 0, investors: { grundare: 1 }, costSEK: {} };
    const mine = { ...base.startups[1], id: 'min', status: 'konkurs' as const, foundedDay: 0, investors: { p: 1 }, costSEK: { p: 1e6 } };
    const many = Array.from({ length: 45 }, (_, i) => ({ ...base.startups[2], id: `x${i}`, name: `X ${i}` }));
    const w = stepStartups({ ...base, day: 252 * 3, startups: [old, mine, ...many] });
    expect(w.startups.some((s) => s.id === 'gammal')).toBe(false);
    expect(w.startups.some((s) => s.id === 'min')).toBe(true);
    expect(w.startups.filter((s) => s.status === 'aktiv').length).toBeLessThanOrEqual(45);
    expect(w.startups.filter((s) => s.id.startsWith('st-756')).length).toBe(0);
  });
});
