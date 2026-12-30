import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, HUMAN_ID } from '../../src/engine/world';
import { boardRecommends, seekWhiteKnight, WHITE_KNIGHT_DAY, resolveOffer, acceptanceRate } from '../../src/engine/takeover';
import { decide } from '../../src/engine/ai';
import { createRng } from '../../src/engine/rng';
import { totalShares } from '../../src/engine/company';
import { GLOSSARY } from '../../src/data/glossary';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 5, startCapitalSEK: 1e11, aiCount: 2, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };

function setup() {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK' && x.list === 'Small' && !x.fictional && !x.controllerId)!;
  const ais = w0.players.filter((p) => p.ai);
  const w: World = {
    ...w0,
    companies: w0.companies.map((x) => (x.id === c.id ? { ...x, history: Array(30).fill(x.price) } : x)),
    accounts: w0.accounts.map((a) => (ais.some((p) => p.ai!.accountId === a.id) ? { ...a, cashSEK: 1e12 } : a)),
    players: w0.players.map((p, i) => (p.ai ? { ...p, ai: { ...p.ai, aggression: i === 1 ? 0.2 : 0.9 } } : p)),
  };
  return { w, c, ais };
}
const bid = (w: World, companyId: string, price: number, bidder = HUMAN_ID, accountId = 'p-af') =>
  applyAction(w, { type: 'offer', offer: { bidder, accountId, companyId, pricePerShare: price, consideration: 'kontant', minAcceptance: 0.5, durationDays: 30 } });

describe('styrelsens besked', () => {
  it('rekommenderar vid minst 30 % premie, annars avråder', () => {
    expect(boardRecommends(0.3)).toBe(true);
    expect(boardRecommends(0.1)).toBe(false);
  });
  it('Börsposten skriver styrelsens besked när budet läggs', () => {
    const { w, c } = setup();
    const lo = bid(w, c.id, c.price * 1.1);
    expect(lo.error).toBeUndefined();
    expect(lo.world.offers.at(-1)!.boardRecommends).toBe(false);
    expect(lo.world.news.some((n) => n.title === `Styrelsen i ${c.name} avråder från budet`)).toBe(true);
    const hi = bid(w, c.id, c.price * 1.4);
    expect(hi.world.offers.at(-1)!.boardRecommends).toBe(true);
    expect(hi.world.news.some((n) => n.title === `Styrelsen i ${c.name} rekommenderar budet`)).toBe(true);
  });
  it('styrelsens rekommendation höjer acceptansen', () => {
    expect(acceptanceRate(0.2, true, false)).toBeGreaterThan(acceptanceRate(0.2, false, false));
    const { w, c } = setup();
    const o = bid(w, c.id, c.price * 1.2).world.offers.at(-1)!;
    const rec = resolveOffer(bid(w, c.id, c.price * 1.2).world, { ...o, boardRecommends: true }, undefined);
    expect(rec).toBeTruthy();
  });
});

describe('vit riddare', () => {
  it('styrelsen hittar en vänligare köpare för ett lågt fientligt bud', () => {
    const { w, c, ais } = setup();
    let s = bid(w, c.id, c.price * 1.1).world;
    s = seekWhiteKnight({ ...s, day: s.day + WHITE_KNIGHT_DAY });
    const knight = s.offers.find((o) => o.whiteKnight);
    expect(knight).toBeTruthy();
    expect(knight!.bidder).toBe(s.players.find((p) => p.ai?.aggression === 0.2)!.id);
    expect(knight!.boardRecommends).toBe(true);
    expect(knight!.pricePerShare).toBeGreaterThan(c.price * 1.15);
    expect(s.offers.find((o) => o.bidder === HUMAN_ID)!.status).toBe('överbjuden');
    expect(s.news.some((n) => n.title.includes('vit riddare'))).toBe(true);
  });
  it('ingen vit riddare när styrelsen rekommenderar budet', () => {
    const { w, c } = setup();
    let s = bid(w, c.id, c.price * 1.4).world;
    s = seekWhiteKnight({ ...s, day: s.day + WHITE_KNIGHT_DAY });
    expect(s.offers.some((o) => o.whiteKnight)).toBe(false);
  });
  it('bara en gång per bud', () => {
    const { w, c } = setup();
    let s = bid(w, c.id, c.price * 1.1).world;
    s = seekWhiteKnight({ ...s, day: s.day + WHITE_KNIGHT_DAY });
    const n = s.offers.length;
    s = seekWhiteKnight(s);
    expect(s.offers.length).toBe(n);
  });
});

describe('budstrid mellan motspelare', () => {
  it('en raider med en post bjuder över en annan motspelares bud', () => {
    const { w, c, ais } = setup();
    const [a1, a2] = ais;
    const raider = { ...a2.ai!, style: 'raider' as const, aggression: 1 };
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    let s: World = {
      ...w,
      players: w.players.map((p) => (p.id === a2.id ? { ...p, ai: raider } : p)),
      accounts: w.accounts.map((a) => (a.id === raider.accountId ? { ...a, positions: [{ companyId: c.id, cls, qty: Math.ceil(totalShares(c) * 0.12), avgCost: c.price }] } : a)),
    };
    s = bid(s, c.id, c.price * 1.2, a1.id, a1.ai!.accountId).world;
    const acts = decide(raider, s, createRng(1));
    expect(acts.some((x) => x.type === 'offer' && x.offer.companyId === c.id && x.offer.pricePerShare > c.price * 1.2)).toBe(true);
  });
});

describe('ordlistan', () => {
  it('förklarar passivitetsregeln och vit riddare', () => {
    expect(GLOSSARY['passivitetsregeln']).toBeTruthy();
    expect(GLOSSARY['vit-riddare']).toBeTruthy();
  });
});
