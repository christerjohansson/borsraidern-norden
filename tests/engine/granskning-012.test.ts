import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { holdAgm, reconcileControl, NOMINATE_MIN, AI_NOMINATE_MIN } from '../../src/engine/agm';
import { controls } from '../../src/engine/corporate';
import { resolveOffer, seekWhiteKnight, WHITE_KNIGHT_DAY, offerPremium } from '../../src/engine/takeover';
import { mergeVote, merge } from '../../src/engine/capital/merger';
import { distributeShares } from '../../src/engine/capital/restructure';
import { applyAction } from '../../src/engine/world';
import { decide } from '../../src/engine/ai';
import { createRng } from '../../src/engine/rng';
import { aiGreenmail, applyChoice } from '../../src/engine/capital/ethics';
import { totalShares } from '../../src/engine/company';
import { toSEK } from '../../src/engine/money';
import type { CompanyState, GameConfig, Offer, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 21, startCapitalSEK: 1e11, aiCount: 2, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const stake = (c: CompanyState, share: number, avgCost = 1) => c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.floor(sc.shares * share), avgCost }));
const co = (w: World, id: string) => w.companies.find((x) => x.id === id)!;

function base() {
  const w0 = createWorld(cfg);
  const listed = w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional && !x.controllerId && !x.bank && !x.property);
  const ais = w0.players.filter((p) => p.ai);
  return { w0, listed, ais, accOf: (id: string) => (id === HUMAN_ID ? 'p-af' : w0.players.find((p) => p.id === id)!.ai!.accountId) };
}
const own = (w: World, accId: string, positions: ReturnType<typeof stake>): World => ({ ...w, accounts: w.accounts.map((a) => (a.id === accId ? { ...a, positions: [...a.positions, ...positions] } : a)) });

describe('kontroll och ordförande hålls i takt', () => {
  it('en ordförande som själv lägger ett bud behåller kontrollen', () => {
    const { w0, listed } = base();
    const c = listed[0];
    let w: World = own({ ...w0, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, chairId: HUMAN_ID, controllerId: HUMAN_ID, history: Array(30).fill(x.price) } : x)) }, 'p-af', stake(c, 0.31));
    const o: Offer = { id: 'b1', bidder: HUMAN_ID, accountId: 'p-af', companyId: c.id, pricePerShare: c.price * 1.05, consideration: 'kontant', minAcceptance: 0, openDay: 0, closeDay: 20, mandatory: true, status: 'öppen' };
    w = { ...w, offers: [o] };
    const r = resolveOffer(w, o, () => 0.1);
    expect(co(r, c.id).controllerId).toBe(HUMAN_ID);
    expect(co(r, c.id).chairId).toBe(HUMAN_ID);
  });
  it('när en annan part får över hälften försvinner ordföranden och bara majoritetsägaren styr', () => {
    const { w0, listed, ais, accOf } = base();
    const c = listed[0];
    let w: World = own({ ...w0, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, chairId: HUMAN_ID, controllerId: HUMAN_ID } : x)) }, 'p-af', stake(c, 0.25));
    w = own(w, accOf(ais[0].id), stake(c, 0.55));
    w = reconcileControl(w, c.id);
    expect(co(w, c.id).controllerId).toBe(ais[0].id);
    expect(co(w, c.id).chairId ?? null).toBe(null);
    expect(controls(w, HUMAN_ID, co(w, c.id))).toBe(false);
  });
  it('controls nekar en gammal ordförande när någon annan har över hälften', () => {
    const { w0, listed, ais, accOf } = base();
    const c = listed[0];
    let w: World = own({ ...w0, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, chairId: HUMAN_ID, controllerId: ais[0].id } : x)) }, 'p-af', stake(c, 0.25));
    w = own(w, accOf(ais[0].id), stake(c, 0.55));
    expect(controls(w, HUMAN_ID, co(w, c.id))).toBe(false);
  });
  it('en majoritetsägare vinner stämman även utan att kandidera', () => {
    const { w0, listed, ais, accOf } = base();
    const c = listed[0];
    let w: World = own({ ...w0, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, chairId: ais[0].id, controllerId: ais[0].id } : x)) }, accOf(ais[0].id), stake(c, 0.25));
    w = own(w, 'p-af', stake(c, 0.55));
    const r = holdAgm(w, c.id);
    expect(co(r, c.id).controllerId).toBe(HUMAN_ID);
  });
  it('kandidera kräver lika mycket som att behålla posten', () => {
    expect(NOMINATE_MIN).toBe(0.2);
    expect(AI_NOMINATE_MIN).toBeGreaterThanOrEqual(0.2);
  });
});

describe('fusion', () => {
  it('andra människors röster räknas som nej', () => {
    const { w0, listed } = base();
    const [a, t] = listed;
    const w = own(w0, 'p-af', stake(t, 0.7));
    const ratio = (toSEK(t.price, t.currency, w.macro) * 1.3) / toSEK(a.price, a.currency, w.macro);
    expect(mergeVote(w, w0.players.find((p) => p.ai)!.id, a.id, t.id, ratio).passed).toBe(false);
  });
  it('köparens egna aktier i målbolaget makuleras i stället för att bli egna aktier', () => {
    const { w0, listed } = base();
    const [a, t] = listed;
    let w: World = {
      ...w0,
      companies: w0.companies.map((x) => (x.id === a.id ? { ...x, controllerId: HUMAN_ID, investAccountId: 'inv-a' } : x)),
      accounts: [...w0.accounts, { id: 'inv-a', ownerId: `company:${a.id}`, type: 'BOLAG', name: a.name, cashSEK: 0, loanSEK: 0, positions: stake(t, 0.6), derivs: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0 }],
    };
    w = own(w, 'p-af', stake(a, 0.6));
    const ratio = (toSEK(t.price, t.currency, w.macro) * 1.3) / toSEK(a.price, a.currency, w.macro);
    const r = merge(w, HUMAN_ID, a.id, t.id, ratio);
    expect(r.error).toBeUndefined();
    const inv = r.world.accounts.find((x) => x.id === 'inv-a')!;
    expect(inv.positions.some((p) => p.companyId === a.id)).toBe(false);
    expect(totalShares(co(r.world, a.id)) - totalShares(a)).toBeLessThanOrEqual(Math.floor(totalShares(t) * 0.41 * ratio) + 2);
  });
});

describe('vit riddare', () => {
  it('premien räknas från kursen före budet, inte från den uppdrivna kursen', () => {
    const { w0, listed } = base();
    const c = listed.find((x) => x.list === 'Small') ?? listed[0];
    let w: World = { ...w0, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, history: Array(30).fill(x.price) } : x)), accounts: w0.accounts.map((a) => (a.ownerId !== HUMAN_ID ? { ...a, cashSEK: 1e13 } : a)) };
    w = applyAction(w, { type: 'offer', offer: { bidder: HUMAN_ID, accountId: 'p-af', companyId: c.id, pricePerShare: c.price * 1.2, consideration: 'kontant', minAcceptance: 0.5, durationDays: 30 } }).world;
    w = seekWhiteKnight({ ...w, day: w.day + WHITE_KNIGHT_DAY });
    const k = w.offers.find((o) => o.whiteKnight)!;
    expect(k.pricePerShare / c.price - 1).toBeCloseTo(0.3, 2);
    expect(offerPremium(co(w, c.id), k.pricePerShare)).toBeCloseTo(0.3, 2);
  });
});

describe('budstrid mellan motspelare', () => {
  it('en motspelare bjuder inte över igen när den redan har det högsta budet', () => {
    const { w0, listed, ais } = base();
    const c = listed[0];
    const raider = { ...ais[1].ai!, style: 'raider' as const, aggression: 1 };
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    const w: World = {
      ...w0,
      players: w0.players.map((p) => (p.id === ais[1].id ? { ...p, ai: raider } : p)),
      accounts: w0.accounts.map((a) => (a.id === raider.accountId ? { ...a, cashSEK: 1e13, positions: [{ companyId: c.id, cls, qty: Math.ceil(totalShares(c) * 0.12), avgCost: c.price }] } : a)),
      offers: [
        { id: 'o1', bidder: ais[0].id, accountId: ais[0].ai!.accountId, companyId: c.id, pricePerShare: c.price * 1.2, consideration: 'kontant', minAcceptance: 0.5, openDay: 0, closeDay: 30, mandatory: false, status: 'öppen' },
        { id: 'o2', bidder: ais[1].id, accountId: raider.accountId, companyId: c.id, pricePerShare: c.price * 1.3, consideration: 'kontant', minAcceptance: 0.5, openDay: 0, closeDay: 30, mandatory: false, status: 'öppen' },
      ],
    };
    expect(decide(raider, w, createRng(1)).some((x) => x.type === 'offer')).toBe(false);
  });
});

describe('sakutdelning bevarar värdet', () => {
  function setup() {
    const { w0, listed } = base();
    const cap = (x: CompanyState) => x.price * totalShares(x);
    const p = [...listed].sort((x, y) => cap(y) - cap(x))[0];
    const s = listed.find((x) => x.shareClasses.length > 1 && x.id !== p.id && cap(x) < cap(p) / 5)!;
    let w: World = {
      ...w0,
      companies: w0.companies.map((x) => (x.id === p.id ? { ...x, controllerId: HUMAN_ID, investAccountId: 'inv-p' } : x.id === s.id ? { ...x, status: 'delisted' as const, controllerId: `company:${p.id}` } : x)),
      accounts: [...w0.accounts, { id: 'inv-p', ownerId: `company:${p.id}`, type: 'BOLAG', name: p.name, cashSEK: 0, loanSEK: 0, positions: stake(s, 1), derivs: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0 }],
      funds: w0.funds.map((f, i) => (i === 0 ? { ...f, holdings: [...f.holdings, { companyId: p.id, cls: p.shareClasses[0].cls, qty: 1000 }] } : f)),
    };
    w = own(w, 'p-af', stake(p, 0.6));
    return { w, p, s };
  }
  it('alla aktieslag fördelas, inte bara det första', () => {
    const { w, p, s } = setup();
    const r = distributeShares(w, p.id, s.id).world;
    const classes = new Set(r.accounts.find((a) => a.id === 'p-af')!.positions.filter((x) => x.companyId === s.id).map((x) => x.cls));
    expect(classes.size).toBe(s.shareClasses.length);
  });
  it('en fond som äger moderbolaget får aktier i dotterbolaget', () => {
    const { w, p, s } = setup();
    const q = (x: World) => x.funds[0].holdings.filter((h) => h.companyId === s.id).reduce((a, h) => a + h.qty, 0);
    const r = distributeShares(w, p.id, s.id).world;
    expect(q(r)).toBeGreaterThan(q(w));
  });
  it('en liten ägare får bråkdelen kontant', () => {
    const { w, p, s } = setup();
    const tiny = own(w, w.accounts.find((a) => a.ownerId !== HUMAN_ID && a.type === 'AF')!.id, [{ companyId: p.id, cls: p.shareClasses[0].cls, qty: 1, avgCost: 1 }]);
    const id = tiny.accounts.find((a) => a.ownerId !== HUMAN_ID && a.type === 'AF')!.id;
    const before = tiny.accounts.find((a) => a.id === id)!.cashSEK;
    const r = distributeShares(tiny, p.id, s.id).world;
    expect(r.accounts.find((a) => a.id === id)!.cashSEK).toBeGreaterThan(before);
  });
});

describe('greenmail-dilemmat', () => {
  it('betala när kassan inte räcker köper inte tillbaka posten', () => {
    const { w0, listed, ais, accOf } = base();
    const c = listed[0];
    let w: World = { ...w0, day: 200, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID, cash: 0 } : x)) };
    w = own(own(w, 'p-af', stake(c, 0.6)), accOf(ais[0].id), stake(c, 0.07));
    const r = aiGreenmail(w);
    const d = r.dilemmas.find((x) => x.kind === 'greenmail')!;
    const s = applyChoice(r, d.id, 'betala', false);
    expect(co(s, c.id).cash).toBe(0);
    expect(s.accounts.find((a) => a.id === accOf(ais[0].id))!.positions.some((p) => p.companyId === c.id)).toBe(true);
  });
});
