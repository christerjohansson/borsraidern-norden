import { describe, it, expect } from 'vitest';
import { handleMessage, initialState, type EngineState } from '../../src/worker/protocol';
import { replay, worldHash } from '../../src/classroom/replay';
import { optionUnderlyings, expiries, strikes, underlyingData, optionKey } from '../../src/engine/instruments/options';
import { ALL_COMPANIES } from '../../src/data/companies';
import example from '../../docs/moddar/exempel-modd.json';
import type { Action, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 5, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Elev', classroom: { code: 'TEST', years: 1 } };
const send = (s: EngineState, m: Parameters<typeof handleMessage>[1]) => handleMessage(s, m).state;
const act = (s: EngineState, a: Action) => send(s, { t: 'action', a });
const W = (s: EngineState) => s.world as World;

describe('logg och omspelning', () => {
  it('ett klassrumsspel med affärer mitt på dagen, dilemma, optioner och continue spelas om till samma värld', () => {
    let s = send(initialState(), { t: 'new', cfg });
    s = send(s, { t: 'speed', daysPerMinute: 20 });
    s = send(s, { t: 'subtick', dt: 1500 });
    const big = W(s).companies.filter((c) => c.status === 'listed' && c.list === 'Large' && c.currency === 'SEK' && !c.bank);
    s = act(s, { type: 'order', accountId: 'p-af', companyId: big[0].id, cls: big[0].shareClasses.find((x) => x.listed)!.cls, qty: 500 });
    // Kör tills dilemmat dyker upp (frö 5: dag 7) och svara.
    for (let i = 0; i < 40 && !W(s).dilemmas.length; i++) s = send(s, { t: 'subtick', dt: 700 });
    expect(W(s).dilemmas.length).toBeGreaterThan(0);
    s = act(s, { type: 'dilemma', id: W(s).dilemmas[0].id, choice: 'ignorera' });
    s = send(s, { t: 'speed', daysPerMinute: 20 });
    s = send(s, { t: 'subtick', dt: 1100 });
    s = act(s, { type: 'order', accountId: 'p-af', companyId: big[1].id, cls: big[1].shareClasses.find((x) => x.listed)!.cls, qty: -300 });
    const u = optionUnderlyings(W(s)).find((x) => x !== 'IDX')!;
    const S = underlyingData(W(s), u)!.S;
    s = act(s, { type: 'deriv', accountId: 'p-af', key: optionKey(u, true, strikes(S)[4], expiries(W(s).day)[0]), qty: 2 });
    s = send(s, { t: 'tick', days: 12 });
    s = send(s, { t: 'continue' });
    s = act(s, { type: 'watch', companyId: big[2].id, on: true });
    s = send(s, { t: 'subtick', dt: 2300 });
    const live = W(s);
    expect(live.log!.length).toBe(6);
    expect(live.log!.some((e) => e.a.type === 'continue')).toBe(true);
    expect(live.log!.some((e) => e.f > 0 && e.f < 1)).toBe(true);
    const re = replay(live.config, ALL_COMPANIES, live.modFile, live.log!, live.day, live.intraday?.f ?? 1);
    expect(re.day).toBe(live.day);
    expect(worldHash(re)).toBe(worldHash(live));
  });

  it('omspelning med modd ger samma värld', () => {
    let s = send(initialState(), { t: 'new', cfg: { ...cfg, seed: 8 }, mod: example });
    s = send(s, { t: 'tick', days: 3 });
    const c = W(s).companies.find((x) => x.id === 'mod-hav-verkstad')!;
    s = act(s, { type: 'order', accountId: 'p-af', companyId: c.id, cls: 'B', qty: 1000 });
    s = send(s, { t: 'tick', days: 5 });
    const live = W(s);
    const re = replay(live.config, ALL_COMPANIES, live.modFile, live.log!, live.day);
    expect(worldHash(re)).toBe(worldHash(live));
  });

  it('utan klassrumsläge loggas inget, och en nekad åtgärd loggas inte', () => {
    const { classroom: _c, ...plain } = cfg;
    let s = send(initialState(), { t: 'new', cfg: plain });
    s = act(s, { type: 'order', accountId: 'p-af', companyId: W(s).companies[0].id, cls: W(s).companies[0].shareClasses[0].cls, qty: 10 });
    expect(W(s).log).toBeUndefined();
    let k = send(initialState(), { t: 'new', cfg });
    k = act(k, { type: 'order', accountId: 'p-af', companyId: 'finns-inte', cls: 'B', qty: 10 });
    expect(W(k).log ?? []).toHaveLength(0);
  });

  it('worldHash ändras när förmögenheten ändras men inte av nyheter', () => {
    const s = send(initialState(), { t: 'new', cfg });
    const w = W(s);
    const h = worldHash(w);
    expect(worldHash({ ...w, news: [] })).toBe(h);
    expect(worldHash({ ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: a.cashSEK + 1 } : a)) })).not.toBe(h);
  });
});
