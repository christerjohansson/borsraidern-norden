import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { applyCorp } from '../../src/engine/corporate';
import { distributeShares, stepAiDistributions } from '../../src/engine/capital/restructure';
import { totalShares } from '../../src/engine/company';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 10, startCapitalSEK: 1e11, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const stake = (c: CompanyState, share: number) => c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.floor(sc.shares * share), avgCost: 10 }));
const co = (w: World, id: string) => w.companies.find((x) => x.id === id)!;
const qtyOf = (w: World, accId: string, cid: string) => w.accounts.find((a) => a.id === accId)!.positions.filter((p) => p.companyId === cid).reduce((s, p) => s + p.qty, 0);

function setup(subStatus: 'listed' | 'delisted' = 'delisted', owner = HUMAN_ID) {
  const w0 = createWorld(cfg);
  const listed = w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional);
  // Dotterbolaget måste vara värt mindre än moderbolaget, annars går utdelningen inte att göra.
  const cap = (x: CompanyState) => x.price * totalShares(x);
  const p = [...listed].sort((a, b) => cap(b) - cap(a))[0];
  const s = listed.find((x) => x.id !== p.id && cap(x) < cap(p) / 3)!;
  const ownerAcc = owner === HUMAN_ID ? 'p-af' : w0.players.find((x) => x.id === owner)!.ai!.accountId;
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === p.id ? { ...x, controllerId: owner, investAccountId: 'inv-p' } : x.id === s.id ? { ...x, status: subStatus, controllerId: `company:${p.id}` } : x)),
    accounts: [...w0.accounts.map((a) => (a.id === ownerAcc ? { ...a, positions: stake(p, 0.6) } : a)),
      { id: 'inv-p', ownerId: `company:${p.id}`, type: 'BOLAG', name: p.name, cashSEK: 0, loanSEK: 0, positions: stake(s, 0.9), derivs: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0 }],
  };
  return { w, p, s };
}

describe('sakutdelning', () => {
  it('moderbolagets ägare får aktier i dotterbolaget i proportion till sitt kapital', () => {
    const { w, p, s } = setup();
    const r = applyCorp(w, HUMAN_ID, p.id, { kind: 'distributeShares', subsidiaryId: s.id });
    expect(r.error).toBeUndefined();
    const held = qtyOf(w, 'p-af', p.id);
    const subQty = stake(s, 0.9).reduce((x, y) => x + y.qty, 0);
    expect(qtyOf(r.world, 'p-af', s.id)).toBe(Math.floor((held / totalShares(p)) * subQty));
    expect(qtyOf(r.world, 'inv-p', s.id)).toBe(0);
  });
  it('ett avnoterat dotterbolag noteras med egen kurs', () => {
    const { w, p, s } = setup('delisted');
    const r = applyCorp(w, HUMAN_ID, p.id, { kind: 'distributeShares', subsidiaryId: s.id }).world;
    expect(co(r, s.id).status).toBe('listed');
    expect(r.news.some((n) => n.title === `${s.name} noteras på börsen`)).toBe(true);
    expect(r.news.some((n) => n.title === `${p.name} delar ut aktierna i ${s.name}`)).toBe(true);
  });
  it('moderbolagets kurs sjunker med värdet av utdelningen och anskaffningsvärdet delas upp', () => {
    const { w, p, s } = setup('listed');
    const r = applyCorp(w, HUMAN_ID, p.id, { kind: 'distributeShares', subsidiaryId: s.id }).world;
    expect(co(r, p.id).price).toBeLessThan(p.price);
    const pa = r.accounts.find((a) => a.id === 'p-af')!;
    const parentCost = pa.positions.filter((x) => x.companyId === p.id).reduce((x, y) => x + y.qty * y.avgCost, 0);
    const subCost = pa.positions.filter((x) => x.companyId === s.id).reduce((x, y) => x + y.qty * y.avgCost, 0);
    const before = w.accounts.find((a) => a.id === 'p-af')!.positions.filter((x) => x.companyId === p.id).reduce((x, y) => x + y.qty * y.avgCost, 0);
    expect(parentCost + subCost).toBeCloseTo(before, -2);
  });
  it('ger fel när bolaget inte äger aktier i dotterbolaget', () => {
    const { w, p } = setup();
    const other = w.companies.find((x) => x.status === 'listed' && x.id !== p.id && !w.accounts.find((a) => a.id === 'inv-p')!.positions.some((y) => y.companyId === x.id))!;
    expect(applyCorp(w, HUMAN_ID, p.id, { kind: 'distributeShares', subsidiaryId: other.id }).error).toMatch(/äger inga aktier/);
  });
  it('motspelare delar ibland ut dotterbolag', () => {
    const w0 = createWorld(cfg);
    const ai = w0.players.find((x) => x.ai)!.id;
    const { w, s } = setup('delisted', ai);
    let r = w;
    for (let y = 0; y < 30 && co(r, s.id).status !== 'listed'; y++) r = stepAiDistributions({ ...r, day: 150 + y * 252 });
    expect(co(r, s.id).status).toBe('listed');
  });
  it('fungerar också via funktionen direkt', () => {
    const { w, p, s } = setup();
    expect(distributeShares(w, p.id, s.id).error).toBeUndefined();
  });
});
