import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, applyAction, stepDay, HUMAN_ID } from '../../src/engine/world';
import { addHeat } from '../../src/engine/supervision';
import { behaviour } from '../../src/engine/learning';
import { stepChains } from '../../src/engine/chains';
import { migrateWorld } from '../../src/save/migrate';
import { handleMessage, initialState, type EngineState } from '../../src/worker/protocol';
import { optionKey, optionUnderlyings, strikes, expiries } from '../../src/engine/instruments/options';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 31, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const big = (w: World) => w.companies.find((c) => c.list === 'Large' && c.currency === 'SEK' && !c.fictional && c.status === 'listed')!;

describe('etapp 6 – rättningar efter granskningen', () => {
  it('handelsförbud stoppar också derivat, fondaffärer och teckning', () => {
    const w = addHeat(createWorld(cfg), HUMAN_ID, 90, 'test');
    const c = big(w);
    const key = optionKey(c.id, true, Math.round(c.price), w.day + 63);
    expect(applyAction(w, { type: 'deriv', accountId: 'p-af', key, qty: 1 }).error).toMatch(/handelsförbud/i);
    expect(applyAction(w, { type: 'fundTrade', fundId: 'x', companyId: c.id, cls: 'B', qty: 1, owner: HUMAN_ID }).error).toMatch(/handelsförbud/i);
    expect(applyAction(w, { type: 'subscribe', ipoId: 'x', accountId: 'p-af', qty: 1 }).error).toMatch(/handelsförbud/i);
  });

  it('köpoptioner på ett insidertips räknas som insiderhandel', () => {
    let w = createWorld(cfg);
    const c = w.companies.find((x) => x.id === optionUnderlyings(w).find((u) => w.companies.some((y) => y.id === u)))!;
    w = setL(w, { tips: [{ id: 't', contactId: 'portier', companyId: c.id, dir: 1, createdDay: w.day, horizon: 10, insider: true, truth: true, resolved: false }] });
    const key = optionKey(c.id, true, strikes(c.price)[Math.floor(strikes(c.price).length / 2)], expiries(w.day)[0]);
    const r = applyAction(w, { type: 'deriv', accountId: 'p-af', key, qty: 1 });
    if (r.error) throw new Error(r.error);
    expect(r.world.players.find((p) => p.id === HUMAN_ID)!.heat).toBe(30);
  });

  it('kurslarm utlöses inte av dagens stängning när börsdagen börjar', () => {
    let w = createWorld(cfg);
    const c = big(w);
    w = setL(w, { alerts: [{ id: 'a', companyId: c.id, kind: 'över', price: c.price * 0.5 }] });
    expect(L(stepDay(w)).alerts).toHaveLength(1);
    let s: EngineState = { ...initialState(), world: w };
    s = handleMessage(s, { t: 'tick', days: 1 }).state;
    expect(L(s.world!).alerts).toHaveLength(0);
  });

  it('vyn visar inte dagens stängning i historiken under börsdagen', () => {
    let s: EngineState = handleMessage(initialState(), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'tick', days: 3 }).state;
    s = handleMessage(s, { t: 'speed', daysPerMinute: 1 }).state;
    const r = handleMessage(s, { t: 'subtick', dt: 250 });
    expect(r.state.world!.intraday).toBeDefined();
    const snap = r.out.find((o) => o.t === 'snapshot');
    if (!snap || snap.t !== 'snapshot') throw new Error('ingen snapshot');
    expect(snap.view.learning.historyDays).toBe(L(r.state.world!).history.length - 1);
  });

  it('migrerade v4-spel får de påhittade bolagen', () => {
    const w = createWorld(cfg);
    const v4 = { ...w, version: 4 as const, companies: w.companies.filter((c) => !c.fictional) };
    const m = migrateWorld(v4);
    expect(m.companies.filter((c) => c.fictional)).toHaveLength(8);
    expect(m.companies.filter((c) => c.fictional).every((c) => c.status === 'listed' && c.price > 0)).toBe(true);
  });

  it('snabbare tid nekas medan en reflektion väntar', () => {
    let s: EngineState = handleMessage(initialState(), { t: 'new', cfg }).state;
    s = { ...s, world: setL(s.world!, { reflections: [{ id: 'r', chainId: 'itbubblan', title: 'IT-bubblan', startDay: 0, endDay: 1, me: 0, index: 0, trades: 0, questions: ['a', 'b', 'c'], lesson: 'l' }] }) };
    const r = handleMessage(s, { t: 'speed', daysPerMinute: 5 });
    expect(r.state.speed).toBe(0);
    expect(r.out[0]).toEqual({ t: 'error', message: 'Besvara eller hoppa över reflektionen efter krisen först.' });
  });

  it('beteendemåtten jämför i samma valuta även för utländska bolag', () => {
    let w = createWorld(cfg);
    const eur = w.companies.find((c) => c.currency === 'EUR' && c.status === 'listed' && c.list === 'Large')!;
    const cls = eur.shareClasses.find((s) => s.listed)!.cls;
    w = applyAction(w, { type: 'order', accountId: 'p-af', companyId: eur.id, cls, qty: 100 }).world;
    // Sälj direkt till ungefär samma pris: varken tydlig vinst eller tydlig förlust i lokal valuta.
    w = applyAction(w, { type: 'order', accountId: 'p-af', companyId: eur.id, cls, qty: -50 }).world;
    const sell = L(w).trades.at(-1)!;
    expect(Math.abs(sell.price / sell.avgCost - 1)).toBeLessThan(0.05);
    expect(behaviour(w).trades).toBe(2);
  });

  it('en kedja som minskar skulden skapar inte mer eget kapital än skulden minskar', () => {
    let w = createWorld(cfg);
    w = { ...w, companies: w.companies.map((c) => (c.id === 'fx-sund' ? { ...c, debt: 100, equity: 1000 } : c)) };
    w = stepChains({ ...w, chains: [{ id: 'ranta500', startDay: w.day - 105, step: 4, done: false, indexStart: 1, worthStart: 1 }] });
    const sund = w.companies.find((c) => c.id === 'fx-sund')!;
    expect(sund.debt).toBe(0);
    expect(sund.equity).toBe(1100);
  });
});
