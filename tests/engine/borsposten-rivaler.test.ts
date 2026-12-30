import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID, stepDay } from '../../src/engine/world';
import { logRivalAction, weeklyDeal, interview, powerList, rivalries, RIVAL_LOG_MIN_SEK } from '../../src/engine/press';
import type { GameConfig, Offer, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 6, startCapitalSEK: 1e10, aiCount: 3, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test', personas: ['person-kjaer', 'person-brekke', 'person-aberg'] };
const ais = (w: World) => w.players.filter((p) => p.ai);
const offer = (id: string, bidder: string, companyId: string): Offer => ({ id, bidder, accountId: 'x', companyId, pricePerShare: 1, consideration: 'kontant', minAcceptance: 0.5, openDay: 0, closeDay: 30, status: 'öppen', mandatory: false } as unknown as Offer);

describe('Börsposten om motspelarna', () => {
  it('loggar bara stora affärer', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK')!;
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    const a = ais(w0)[0];
    const small = logRivalAction(w0, a.id, { type: 'order', accountId: a.ai!.accountId, companyId: c.id, cls, qty: 1 });
    expect(small.rivalLog ?? []).toHaveLength(0);
    const qty = Math.ceil(RIVAL_LOG_MIN_SEK / c.price) + 1;
    const filled = (q: number): World => ({ ...w0, accounts: w0.accounts.map((x) => (x.id === a.ai!.accountId ? { ...x, positions: [...x.positions, { companyId: c.id, cls, qty: q, avgCost: c.price }] } : x)) });
    const big = logRivalAction(filled(qty), a.id, { type: 'order', accountId: a.ai!.accountId, companyId: c.id, cls, qty }, w0);
    expect(big.rivalLog).toHaveLength(1);
    expect(big.rivalLog![0].text).toContain(c.name);
    expect(big.rivalLog![0].text).toMatch(/^köper/);
    const short = logRivalAction(filled(-qty), a.id, { type: 'order', accountId: a.ai!.accountId, companyId: c.id, cls, qty: -qty }, w0);
    expect(short.rivalLog![0].text).toMatch(/^blankar/);
    const bid = logRivalAction(w0, a.id, { type: 'offer', offer: { bidder: a.id, accountId: a.ai!.accountId, companyId: c.id, pricePerShare: c.price * 1.3, consideration: 'kontant', minAcceptance: 0.5, durationDays: 25 } });
    expect(bid.rivalLog![0].text).toMatch(/bud/);
  });

  it('veckans affär skrivs var femte börsdag om den största affären, och inte alls utan affärer', () => {
    const w0 = { ...createWorld(cfg), day: 10 };
    expect(weeklyDeal(w0)).toBe(w0);
    const [a, b] = ais(w0);
    const w = { ...w0, rivalLog: [{ day: 7, player: a.id, text: 'köper aktier i X för 20 Mkr', valueSEK: 2e7 }, { day: 8, player: b.id, text: 'köper aktier i Y för 90 Mkr', valueSEK: 9e7 }, { day: 3, player: a.id, text: 'gammal affär', valueSEK: 9e9 }] };
    const out = weeklyDeal(w);
    const n = out.news.at(-1)!;
    expect(n.title).toMatch(/^Veckans affär/);
    expect(n.person).toBe(b.id);
    expect(n.body).toContain('Y');
    expect(weeklyDeal({ ...w, day: 11 })).toEqual({ ...w, day: 11 });
  });

  it('en porträttintervju och maktlistan varje kvartal', () => {
    const w0 = createWorld(cfg);
    const i1 = interview({ ...w0, day: 15 }).news.at(-1)!;
    const i2 = interview({ ...w0, day: 78 }).news.at(-1)!;
    expect(i1.title).toMatch(/^Möt /);
    expect(i1.person).not.toBe(i2.person);
    expect(interview({ ...w0, day: 16 }).news).toHaveLength(w0.news.length);
    const pl = powerList({ ...w0, day: 40 }).news.at(-1)!;
    expect(pl.title).toBe('Börspostens maktlista');
    expect(pl.body).toContain('Test');
    expect(pl.body.split('\n').length).toBeGreaterThanOrEqual(4);
  });

  it('en rivalitet skrivs en gång när två parter bjuder på samma bolag', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.status === 'listed')!;
    const [a] = ais(w0);
    const w: World = { ...w0, offers: [offer('o1', a.id, c.id), offer('o2', HUMAN_ID, c.id)] };
    const once = rivalries(w);
    expect(once.news.at(-1)!.title).toContain(c.name);
    expect(once.news.at(-1)!.person).toBe(a.id);
    expect(rivalries(once).news).toHaveLength(once.news.length);
  });

  it('dagssteget skriver veckans affär när motspelarna handlat', () => {
    let w = createWorld({ ...cfg, aiDifficulty: 'svår' });
    for (let i = 0; i < 40; i++) w = stepDay(w);
    expect(w.news.some((n) => n.title.startsWith('Veckans affär'))).toBe(true);
  });
});
