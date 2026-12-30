import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { applyCorp } from '../../src/engine/corporate';
import { reconcileControl } from '../../src/engine/agm';
import { mergePremium } from '../../src/engine/capital/merger';
import { toSEK } from '../../src/engine/money';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';
import type { BondIssue } from '../../src/engine/instruments/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 8, startCapitalSEK: 1e11, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const stake = (c: CompanyState, share: number) => c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.floor(sc.shares * share), avgCost: 1 }));
const co = (w: World, id: string) => w.companies.find((x) => x.id === id)!;
const ratioFor = (w: World, a: CompanyState, t: CompanyState, prem: number) => ((1 + prem) * toSEK(t.price, t.currency, w.macro)) / toSEK(a.price, a.currency, w.macro);

function setup() {
  const w0 = createWorld(cfg);
  const listed = w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional && !x.bank && !x.property);
  const a = listed[0], t = listed.find((x) => x.id !== a.id && x.sector !== a.sector)!;
  const aiAcc = w0.players.find((p) => p.ai)!.ai!.accountId;
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === a.id ? { ...x, controllerId: HUMAN_ID } : x)),
    accounts: w0.accounts.map((x) => (x.id === 'p-af' ? { ...x, positions: [...stake(a, 0.6), ...stake(t, 0.7)] } : x)),
  };
  return { w, a, t, aiAcc };
}

describe('småsaker från granskningen av 0.12', () => {
  it('en majoritetsägare blir ordförande utan att vänta på stämman', () => {
    const { w, a } = setup();
    const r = reconcileControl({ ...w, companies: w.companies.map((x) => (x.id === a.id ? { ...x, chairId: null } : x)) }, a.id);
    expect(co(r, a.id).chairId).toBe(HUMAN_ID);
  });

  it('en blankning som möter ett långt innehav i fusionen nettas och vinsten bokförs', () => {
    const { w, a, t, aiAcc } = setup();
    const clsA = [...a.shareClasses].filter((s) => s.listed).sort((x, y) => x.votesPerShare - y.votesPerShare)[0].cls, clsT = t.shareClasses.find((s) => s.listed)!.cls;
    const ww: World = { ...w, accounts: w.accounts.map((x) => (x.id === aiAcc ? { ...x, realizedGainsYTD: 0, positions: [{ companyId: a.id, cls: clsA, qty: 100_000, avgCost: a.price * 0.5 }, { companyId: t.id, cls: clsT, qty: -1000, avgCost: t.price }] } : x)) };
    const ratio = ratioFor(ww, a, t, 0.4);
    const res = applyCorp(ww, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio });
    expect(res.error).toBeUndefined();
    const r = res.world;
    const acc = r.accounts.find((x) => x.id === aiAcc)!;
    const p = acc.positions.find((x) => x.companyId === a.id && x.cls === clsA)!;
    expect(p.qty).toBe(100_000 + Math.trunc(-1000 * ratio));
    expect(p.avgCost).toBeCloseTo(a.price * 0.5, 6); // det långa innehavet behåller sitt anskaffningsvärde
    expect(acc.realizedGainsYTD).not.toBe(0);
  });

  it('en konvertibel i målbolaget blir konvertibel i det överlevande bolaget', () => {
    const { w, a, t } = setup();
    const bond: BondIssue = { id: `${t.id}-bx`, issuer: t.id, currency: t.currency, coupon: 0.02, faceSEK: 1000, issueDay: 0, maturityDay: 2000, outstanding: 100, convertPrice: t.price * 1.25 } as BondIssue;
    const ww: World = { ...w, bonds: [...w.bonds, bond] };
    const ratio = ratioFor(ww, a, t, 0.4);
    expect(mergePremium(ww, a, t, ratio)).toBeCloseTo(0.4, 6);
    const r = applyCorp(ww, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio }).world;
    const b = r.bonds.find((x) => x.id === bond.id)!;
    expect(b.issuer).toBe(a.id);
    expect(b.convertPrice).toBeCloseTo(toSEK(t.price * 1.25 / ratio, t.currency, ww.macro) / toSEK(1, a.currency, ww.macro), 6);
  });
});
