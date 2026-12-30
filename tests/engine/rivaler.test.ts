import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { recordGrudges, ethicalExits, aiRumours } from '../../src/engine/rivals';
import { decide } from '../../src/engine/ai';
import type { Action, CompanyState, GameConfig, Offer, World } from '../../src/engine/types';
import type { Rng } from '../../src/engine/rng';

const cfg: GameConfig = { mode: 'sandlåda', seed: 4, startCapitalSEK: 1e11, aiCount: 3, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test', personas: ['person-baronessan', 'person-virtanen', 'person-thorsson'] };
const stake = (c: CompanyState, share: number) => c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.floor(s.shares * share), avgCost: 1 }));
const ai = (w: World, i: number) => w.players.filter((p) => p.ai)[i];
const own = (w: World, accId: string, pos: ReturnType<typeof stake>): World => ({ ...w, accounts: w.accounts.map((a) => (a.id === accId ? { ...a, positions: [...a.positions, ...pos] } : a)) });

function base() {
  const w0 = createWorld(cfg);
  const c = w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional)[0];
  return { w0, c };
}

describe('motspelarnas minne', () => {
  it('en motspelare med en post blir arg när en människa tar bolaget', () => {
    const { w0, c } = base();
    const before = own(w0, ai(w0, 0).ai!.accountId, stake(c, 0.05));
    const after: World = { ...before, companies: before.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)) };
    const w = recordGrudges(before, after, { companyId: c.id, bidder: HUMAN_ID } as Offer);
    expect(ai(w, 0).ai!.grudge![HUMAN_ID]).toBe(1);
    expect(ai(w, 1).ai!.grudge![HUMAN_ID] ?? 0).toBe(0);
    expect(w.news.at(-1)!.person).toBe(ai(w, 0).id);
    // Aggen stannar vid 3.
    let x = w; for (let i = 0; i < 5; i++) x = recordGrudges(before, { ...after, players: x.players }, { companyId: c.id, bidder: HUMAN_ID } as Offer);
    expect(ai(x, 0).ai!.grudge![HUMAN_ID]).toBe(3);
  });

  it('en arg raider bjuder över människans bud även utan stor post, och högre', () => {
    const { w0 } = base();
    const c = [...w0.companies.filter((x) => x.status === 'listed' && x.currency === 'SEK' && !x.fictional)].sort((a, b) => a.price * a.shareClasses.reduce((s, k) => s + k.shares, 0) - b.price * b.shareClasses.reduce((s, k) => s + k.shares, 0))[0];
    const offer: Offer = { id: 'o1', bidder: HUMAN_ID, accountId: 'p-af', companyId: c.id, pricePerShare: c.price * 1.3, consideration: 'kontant', minAcceptance: 0.5, openDay: 0, closeDay: 25, status: 'öppen', mandatory: false } as unknown as Offer;
    const r = ai(w0, 0);
    const calm: World = { ...w0, offers: [offer] };
    const low = { next: () => 0.01, normal: () => 0, state: () => 0 } as unknown as Rng;
    const bid = (w: World) => decide(w.players.find((p) => p.id === r.id)!.ai!, w, low).find((a): a is Extract<Action, { type: 'offer' }> => a.type === 'offer');
    expect(bid(calm)).toBeUndefined();
    const angry: World = { ...calm, players: calm.players.map((p) => (p.id === r.id ? { ...p, ai: { ...p.ai!, grudge: { [HUMAN_ID]: 2 } } } : p)) };
    const b = bid(angry)!;
    expect(b).toBeTruthy();
    expect(b.offer.pricePerShare).toBeGreaterThanOrEqual(offer.pricePerShare * 1.25);
  });

  it('en etisk motspelare säljer hälften i bolag som styrs av en människa med dåligt rykte', () => {
    const { w0, c } = base();
    const virt = ai(w0, 1);
    let w = own(w0, virt.ai!.accountId, stake(c, 0.001));
    w = { ...w, day: 63, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)) };
    const qty = (x: World) => x.accounts.find((a) => a.id === virt.ai!.accountId)!.positions.filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0);
    expect(qty(ethicalExits(w))).toBe(qty(w));
    const bad: World = { ...w, players: w.players.map((p) => (p.id === HUMAN_ID ? { ...p, karma: -30 } : p)) };
    const out = ethicalExits(bad);
    expect(qty(out)).toBeLessThan(qty(w) * 0.6);
    expect(out.news.some((n) => n.person === virt.id && n.companyId === c.id)).toBe(true);
  });

  it('en oetisk motspelare sprider ibland rykten mot människans bolag och får själv tillsynsrisk', () => {
    const { w0, c } = base();
    const thor = ai(w0, 2), baron = ai(w0, 0), virt = ai(w0, 1);
    let hits = 0;
    for (let d = 30; d < 30 + 63 * 12; d += 63) {
      const w: World = { ...w0, day: d, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)) };
      const out = aiRumours(w);
      if (out.companies.find((x) => x.id === c.id)!.price < c.price) {
        hits++;
        const who = out.news.at(-1)!.person!;
        expect([thor.id, baron.id]).toContain(who);
        expect(out.players.find((p) => p.id === who)!.heat ?? 0).toBeGreaterThan(0);
        // Den etiska pensionsförvaltaren sprider aldrig rykten.
        expect(out.news.filter((n) => n.day === d && n.person === virt.id)).toHaveLength(0);
      }
    }
    expect(hits).toBeGreaterThan(0);
    expect(hits).toBeLessThan(12);
    // Utan människostyrda bolag händer inget.
    const quiet: World = { ...w0, day: 30 };
    expect(aiRumours(quiet)).toBe(quiet);
  });
});
