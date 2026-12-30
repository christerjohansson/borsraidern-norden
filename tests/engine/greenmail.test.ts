import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, HUMAN_ID } from '../../src/engine/world';
import { dirtyTrick, GREENMAIL_HEAT, GREENMAIL_PREMIUM, greenmailPays } from '../../src/engine/dirty';
import { aiGreenmail, applyChoice } from '../../src/engine/capital/ethics';
import { totalShares } from '../../src/engine/company';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 12, startCapitalSEK: 1e11, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const stake = (c: CompanyState, share: number) => c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.floor(sc.shares * share), avgCost: c.price }));
const co = (w: World, id: string) => w.companies.find((x) => x.id === id)!;
const heat = (w: World) => w.players.find((p) => p.id === HUMAN_ID)!.heat ?? 0;

function setup(share: number) {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional && !x.controllerId)!;
  const cash = c.price * totalShares(c);
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === c.id ? { ...x, cash } : x)),
    accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: stake(c, share) } : a)),
  };
  return { w, c };
}

describe('greenmail', () => {
  it('kräver minst 5 % av kapitalet', () => {
    const { w, c } = setup(0.02);
    expect(dirtyTrick(w, { kind: 'greenmail', companyId: c.id }).error).toMatch(/5 %/);
  });
  it('när styrelsen betalar köps posten tillbaka med premie och aktierna makuleras', () => {
    const { w, c } = setup(0.08);
    const r = dirtyTrick(w, { kind: 'greenmail', companyId: c.id }, HUMAN_ID, true);
    expect(r.error).toBeUndefined();
    const qty = stake(c, 0.08).reduce((s, p) => s + p.qty, 0);
    const af = r.world.accounts.find((a) => a.id === 'p-af')!;
    expect(af.positions.some((p) => p.companyId === c.id)).toBe(false);
    expect(af.cashSEK).toBeCloseTo(w.accounts.find((a) => a.id === 'p-af')!.cashSEK + qty * c.price * (1 + GREENMAIL_PREMIUM), -2);
    expect(totalShares(co(r.world, c.id))).toBe(totalShares(c) - qty);
    expect(heat(r.world)).toBeGreaterThanOrEqual(GREENMAIL_HEAT * 0.5);
  });
  it('när styrelsen vägrar blir det en nyhet och lite tillsyn', () => {
    const { w, c } = setup(0.08);
    const r = dirtyTrick(w, { kind: 'greenmail', companyId: c.id }, HUMAN_ID, false);
    expect(r.world.accounts.find((a) => a.id === 'p-af')!.positions.some((p) => p.companyId === c.id)).toBe(true);
    expect(r.world.news.at(-1)!.title).toBe(`Styrelsen i ${c.name} säger nej till krav på återköp`);
    expect(heat(r.world)).toBeGreaterThan(0);
  });
  it('större post ger större chans att styrelsen betalar', () => {
    const { w, c } = setup(0.08);
    expect(greenmailPays(w, co(w, c.id), 0.2, 0.5)).toBe(true);
    expect(greenmailPays(w, co(w, c.id), 0.05, 0.9)).toBe(false);
  });
  it('går via åtgärden dirty i spelet', () => {
    const { w, c } = setup(0.08);
    expect(applyAction(w, { type: 'dirty', kind: 'greenmail', companyId: c.id }).error).toBeUndefined();
  });
});

describe('motspelare kräver greenmail av spelaren', () => {
  function mine() {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional && !x.controllerId)!;
    const ai = w0.players.find((p) => p.ai)!;
    const w: World = {
      ...w0, day: 200,
      companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID, cash: c.price * totalShares(c) } : x)),
      accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: stake(c, 0.6) } : a.id === ai.ai!.accountId ? { ...a, positions: stake(c, 0.07), cashSEK: 1 } : a)),
    };
    return { w, c, ai };
  }
  it('blir ett dilemma med valen betala och vägra', () => {
    const { w, c } = mine();
    const r = aiGreenmail(w);
    const d = r.dilemmas.find((x) => x.kind === 'greenmail')!;
    expect(d.companyId).toBe(c.id);
    expect(d.options.map((o) => o.id)).toEqual(['betala', 'vagra']);
  });
  it('betala: bolaget köper tillbaka posten och tillsynen stiger', () => {
    const { w, c, ai } = mine();
    const r = aiGreenmail(w);
    const d = r.dilemmas.find((x) => x.kind === 'greenmail')!;
    const s = applyChoice(r, d.id, 'betala', false);
    expect(s.accounts.find((a) => a.id === ai.ai!.accountId)!.positions.some((p) => p.companyId === c.id)).toBe(false);
    expect(heat(s)).toBeGreaterThan(0);
  });
  it('vägra: motspelaren som saknar pengar till ett bud ger upp', () => {
    const { w, c } = mine();
    const r = aiGreenmail(w);
    const d = r.dilemmas.find((x) => x.kind === 'greenmail')!;
    const s = applyChoice(r, d.id, 'vagra', false);
    expect(s.news.at(-1)!.title).toBe(`Greenmail mot ${c.name} avvisat`);
  });
});
