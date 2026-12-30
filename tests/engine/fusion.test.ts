import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { applyCorp } from '../../src/engine/corporate';
import { mergeVote, mergePremium, MERGE_MAJORITY, stepAiMergers } from '../../src/engine/capital/merger';
import { totalShares } from '../../src/engine/company';
import { toSEK } from '../../src/engine/money';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 8, startCapitalSEK: 1e11, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const stake = (c: CompanyState, share: number) => c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.floor(sc.shares * share), avgCost: 1 }));
const co = (w: World, id: string) => w.companies.find((x) => x.id === id)!;

function setup(targetShare = 0.3) {
  const w0 = createWorld(cfg);
  const listed = w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional && !x.bank && !x.property);
  const a = listed[0], t = listed.find((x) => x.id !== a.id && x.sector !== a.sector)!;
  const aiAcc = w0.players.find((p) => p.ai)!.ai!.accountId;
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === a.id ? { ...x, controllerId: HUMAN_ID } : x)),
    accounts: w0.accounts.map((x) => (x.id === 'p-af' ? { ...x, positions: [...stake(a, 0.6), ...stake(t, targetShare)] }
      : x.id === aiAcc ? { ...x, positions: [{ companyId: t.id, cls: t.shareClasses.find((s) => s.listed)!.cls, qty: -1001, avgCost: t.price }] } : x)),
  };
  return { w, a, t, aiAcc };
}
const fairRatio = (w: World, a: CompanyState, t: CompanyState, premium: number) =>
  (toSEK(t.price, t.currency, w.macro) * (1 + premium)) / toSEK(a.price, a.currency, w.macro);

describe('fusion genom aktiebyte', () => {
  it('kräver två tredjedelar av de avgivna rösterna i målbolaget', () => {
    expect(MERGE_MAJORITY).toBeCloseTo(2 / 3, 10);
    const { w, a, t } = setup(0);
    expect(mergeVote(w, HUMAN_ID, a.id, t.id, fairRatio(w, a, t, 0)).passed).toBe(false);
    expect(mergeVote(w, HUMAN_ID, a.id, t.id, fairRatio(w, a, t, 0.6)).passed).toBe(true);
    expect(mergePremium(w, a, t, fairRatio(w, a, t, 0.25))).toBeCloseTo(0.25, 6);
  });
  it('målbolagets ägare får aktier i det överlevande bolaget enligt bytesförhållandet', () => {
    const { w, a, t } = setup(0.3);
    const ratio = fairRatio(w, a, t, 0.4);
    const r = applyCorp(w, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio });
    expect(r.error).toBeUndefined();
    const before = w.accounts.find((x) => x.id === 'p-af')!.positions.filter((p) => p.companyId === t.id).reduce((s, p) => s + p.qty, 0);
    const pos = r.world.accounts.find((x) => x.id === 'p-af')!.positions;
    expect(pos.some((p) => p.companyId === t.id)).toBe(false);
    const gotA = pos.filter((p) => p.companyId === a.id).reduce((s, p) => s + p.qty, 0) - stake(a, 0.6).reduce((s, p) => s + p.qty, 0);
    expect(gotA).toBe(Math.floor(before * ratio));
    expect(totalShares(co(r.world, a.id))).toBeGreaterThan(totalShares(a));
  });
  it('resultat, kassa och skuld läggs ihop och målbolaget försvinner från börsen', () => {
    const { w, a, t } = setup(0.3);
    const r = applyCorp(w, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio: fairRatio(w, a, t, 0.4) }).world;
    expect(co(r, a.id).ttmRevenue).toBeCloseTo(a.ttmRevenue + t.ttmRevenue, 0);
    expect(co(r, a.id).debt).toBeCloseTo(a.debt + t.debt, 0);
    expect(co(r, t.id).status).not.toBe('listed');
    expect(co(r, t.id).mergedInto).toBe(a.id);
    expect(r.news.some((n) => n.title === `${a.name} och ${t.name} går samman`)).toBe(true);
  });
  it('en blankad position blir en blankning i det överlevande bolaget', () => {
    const { w, a, t, aiAcc } = setup(0.3);
    const ratio = fairRatio(w, a, t, 0.4);
    const r = applyCorp(w, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio }).world;
    const p = r.accounts.find((x) => x.id === aiAcc)!.positions.find((x) => x.companyId === a.id)!;
    expect(p.qty).toBe(Math.trunc(-1001 * ratio));
  });
  it('stämman i målbolaget kan säga nej', () => {
    const { w, a, t } = setup(0);
    const r = applyCorp(w, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio: fairRatio(w, a, t, 0) });
    expect(r.error).toBeUndefined();
    expect(co(r.world, t.id).status).toBe('listed');
    expect(r.world.news.at(-1)!.title).toBe(`Stämman i ${t.name} röstar nej till fusionen med ${a.name}`);
  });
  it('fel för eget bolag, onoterat mål och pågående bud', () => {
    const { w, a, t } = setup(0.3);
    expect(applyCorp(w, HUMAN_ID, a.id, { kind: 'merge', targetId: a.id, ratio: 1 }).error).toMatch(/sig självt/);
    const del: World = { ...w, companies: w.companies.map((x) => (x.id === t.id ? { ...x, status: 'delisted' as const } : x)) };
    expect(applyCorp(del, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio: 1 }).error).toMatch(/noterat/);
    const bid: World = { ...w, offers: [{ id: 'b1', bidder: 'x', accountId: 'x', companyId: t.id, pricePerShare: 1, consideration: 'kontant', minAcceptance: 0, openDay: 0, closeDay: 20, mandatory: false, status: 'öppen' }] };
    expect(applyCorp(bid, HUMAN_ID, a.id, { kind: 'merge', targetId: t.id, ratio: 1 }).error).toMatch(/bud/);
  });
  it('en motspelare slår ibland ihop två bolag i samma bransch', () => {
    const w0 = createWorld(cfg);
    const ai = w0.players.find((p) => p.ai)!;
    const same = w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && x.sector === 'verkstad' && !x.fictional).slice(0, 2);
    const w: World = {
      ...w0, day: 300,
      companies: w0.companies.map((x) => (same.some((s) => s.id === x.id) ? { ...x, controllerId: ai.id } : x)),
      accounts: w0.accounts.map((x) => (x.id === ai.ai!.accountId ? { ...x, positions: same.flatMap((c) => stake(c, 0.6)) } : x)),
    };
    let s = w;
    for (let y = 0; y < 30 && same.every((c) => co(s, c.id).status === 'listed'); y++) s = stepAiMergers({ ...s, day: 300 + y * 252 });
    expect(same.some((c) => co(s, c.id).mergedInto)).toBe(true);
  });
});
