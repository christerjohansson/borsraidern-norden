import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, continueGame } from '../../src/engine/world';
import { endTurn, turnOrder, hotseatAwards, HOTSEAT_IDS } from '../../src/engine/hotseat';
import { withLearning } from '../../src/engine/humans';
import { initialState, handleMessage, buildView } from '../../src/worker/protocol';
import type { GameConfig, World } from '../../src/engine/types';

const seats = ['Ada', 'Bo', 'Cia', 'Dag'].map((name, i) => ({ id: HOTSEAT_IDS[i], name, color: '#336699' }));
const cfg = (n: number, x: Partial<NonNullable<GameConfig['hotseat']>> = {}): GameConfig => ({ mode: 'sandlåda', seed: 91, startCapitalSEK: 1e7, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Ada', hotseat: { seats: seats.slice(0, n), years: 1, turnDays: 21, ...x } });

describe('flera spelare vid samma dator', () => {
  it('ger varje spelare egna konton med samma startkapital', () => {
    const w = createWorld(cfg(4));
    expect(w.players.filter((p) => p.isHuman).map((p) => p.name)).toEqual(['Ada', 'Bo', 'Cia', 'Dag']);
    for (const id of HOTSEAT_IDS) expect(w.accounts.find((a) => a.id === `${id}-af`)!.cashSEK).toBe(1e7);
    expect(w.hotseat).toEqual({ active: 'p', round: 0 });
  });
  it('tiden går först när alla är klara, och nästa runda börjar en annan spelare', () => {
    let w = endTurn(createWorld(cfg(3)));
    expect([w.day, w.hotseat!.active]).toEqual([0, 'p2']);
    w = endTurn(w);
    expect([w.day, w.hotseat!.active]).toEqual([0, 'p3']);
    w = endTurn(w);
    expect(w.day).toBe(21);
    expect(w.hotseat).toEqual({ active: 'p2', round: 1 });
    expect(turnOrder(w)).toEqual(['p2', 'p3', 'p']);
  });
  it('ett dilemma väntar alltid till spelarens nästa tur', () => {
    let seen = 0;
    let w: World = createWorld({ ...cfg(3, { turnDays: 21, years: 5 }), eventFrequency: 2 });
    for (let i = 0; i < 90; i++) {
      const before = new Set(w.dilemmas.map((d) => d.id));
      w = endTurn(w);
      for (const d of w.dilemmas) if (!before.has(d.id)) { seen++; expect(d.deadline!).toBeGreaterThan(w.day); }
    }
    expect(seen).toBeGreaterThan(0);
  }, 120_000);
  it('spelet slutar efter vald längd och utser vinnare i fyra kategorier', () => {
    let w = createWorld(cfg(2, { turnDays: 63 }));
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'p2-af' ? { ...a, cashSEK: 2e7 } : a)) };
    for (let i = 0; i < 8; i++) w = endTurn(w);
    expect(w.day).toBe(252);
    expect(w.status).toBe('mål_uppnått');
    const day = w.day;
    expect(endTurn(w).day).toBe(day);
    const a = hotseatAwards(w);
    expect(a.map((x) => x.id)).toEqual(['formogenhet', 'affar', 'makt', 'process']);
    expect(a[0].winners).toEqual(['p2']);
    // Ingen har handlat eller kontrollerar något: inga vinnare i de kategorierna.
    expect(a[1].winners).toEqual([]);
    expect(a[2].winners).toEqual([]);
    expect(a[3].winners).toEqual([]);
    const on = endTurn(endTurn(continueGame(w)));
    expect(on.day).toBe(day + 63);
    expect(on.status).toBe('pågår');
  }, 60_000);
  it('bästa affär är den största vinsten i en försäljning', () => {
    let w = createWorld(cfg(2));
    const t = (qty: number, price: number, avgCost: number) => ({ day: 1, companyId: w.companies[0].id, qty, price, avgCost, ...(qty < 0 ? { gainSEK: -qty * (price - avgCost) } : {}) });
    w = withLearning(w, 'p', () => ({ trades: [t(100, 50, 50), t(-100, 80, 50)] }));
    w = withLearning(w, 'p2', () => ({ trades: [t(-10, 500, 100)] }));
    expect(hotseatAwards(w)[1]).toMatchObject({ winners: ['p2'], value: 4000 });
  });
  it('protokollet: bara den vars tur det är kan handla, och tidsknapparna är avstängda', () => {
    let s = handleMessage(initialState(), { t: 'new', cfg: cfg(2) }).state;
    const c = s.world!.companies.find((x) => x.status === 'listed' && x.currency === 'SEK')!;
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    const order = (accountId: string) => handleMessage(s, { t: 'action', a: { type: 'order', accountId, companyId: c.id, cls, qty: 10 } });
    expect(order('p2-af').out[0].t).toBe('error');
    s = order('p-af').state;
    for (const m of [{ t: 'speed', daysPerMinute: 5 }, { t: 'skipQuarter' }, { t: 'tick', days: 3 }] as const) {
      const r = handleMessage(s, m);
      expect(r.out[0]).toMatchObject({ t: 'error' });
      expect(r.state.world!.day).toBe(0);
    }
    const r = handleMessage(s, { t: 'endTurn' });
    s = r.state;
    expect(r.out[0]).toMatchObject({ t: 'snapshot' });
    const v = (r.out[0] as { view: ReturnType<typeof buildView> }).view;
    expect(v.me).toBe('p2');
    expect(v.hotseat).toMatchObject({ active: 'p2', next: 'p2', last: true, turnDays: 21 });
    expect(v.myAccounts.every((a) => a.ownerId === 'p2')).toBe(true);
    expect(order('p2-af').out[0].t).toBe('snapshot');
  });
  it('utan flera spelare gör endTurn ingenting', () => {
    const w = createWorld({ ...cfg(2), hotseat: undefined });
    expect(endTurn(w)).toBe(w);
    expect(handleMessage({ ...initialState(), world: w }, { t: 'endTurn' }).out[0].t).toBe('error');
    expect(applyAction(w, { type: 'watch', companyId: w.companies[0].id, on: true }).error).toBeUndefined();
  });
  it('två till fyra spelare med unika namn krävs', () => {
    const bad = (hotseat: unknown) => handleMessage(initialState(), { t: 'new', cfg: { ...cfg(2), hotseat } as GameConfig }).out[0];
    expect(bad({ seats: seats.slice(0, 1), years: 1, turnDays: 21 })).toMatchObject({ t: 'error' });
    expect(bad({ seats: [seats[0], { ...seats[1], name: 'ada' }], years: 1, turnDays: 21 })).toMatchObject({ t: 'error' });
    expect(bad({ seats: seats.slice(0, 2), years: NaN, turnDays: 21 })).toMatchObject({ t: 'error' });
    expect(bad({ seats: seats.slice(0, 2), years: 1, turnDays: 0 })).toMatchObject({ t: 'error' });
  });
});
