import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { handleMessage, initialState, type EngineState, type FromWorker, type WorldView } from '../../src/worker/protocol';
import type { GameConfig } from '../../src/engine/types';
import { startChain } from '../../src/engine/chains';

const cfg: GameConfig = { mode: 'sandlåda', seed: 21, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test', playerDifficulty: 'lätt' };
const view = (out: FromWorker[]): WorldView => { const s = out.find((o) => o.t === 'snapshot'); if (!s || s.t !== 'snapshot') throw new Error('ingen snapshot'); return s.view; };

describe('etapp 6 – protokoll', () => {
  it('vyn har tillsyn, kontakter, lärande, bevakning och nya bolagsfält', () => {
    const r = handleMessage(initialState(), { t: 'new', cfg });
    const v = view(r.out);
    expect(v.supervision).toEqual({ heat: 0, stage: 0, difficulty: 'lätt' });
    expect(v.contacts.contacts).toHaveLength(7);
    expect(v.contacts.contacts[0].reliability).toMatch(/%/);
    expect(v.learning.achievements).toHaveLength(12);
    expect(v.learning.challenges).toHaveLength(3);
    expect(v.watch).toEqual({ watchlist: [], alerts: [] });
    const pol = v.companies.find((c) => c.id === 'fx-pol')!;
    expect(pol.fictional).toBe(true);
    expect(pol.watched).toBe(false);
    expect(v.myAccounts.find((a) => a.type === 'KF')?.label).toBe('Kapitalförsäkring');
  });

  it('åtgärderna når motorn: bevaka, larm och utmaning', () => {
    let s: EngineState = handleMessage(initialState(), { t: 'new', cfg }).state;
    let r = handleMessage(s, { t: 'action', a: { type: 'watch', companyId: 'fx-pol', on: true } });
    expect(view(r.out).companies.find((c) => c.id === 'fx-pol')!.watched).toBe(true);
    s = r.state;
    r = handleMessage(s, { t: 'action', a: { type: 'alert', companyId: 'fx-pol', kind: 'under', price: 0.01 } });
    expect(view(r.out).watch.alerts).toHaveLength(1);
    r = handleMessage(r.state, { t: 'action', a: { type: 'startChallenge', id: 'blankaren' } });
    expect(view(r.out).learning.challenges.find((c) => c.id === 'blankaren')!.status).toBe('pågår');
  });

  it('en avslutad kedja ger en väntande reflektion som kan besvaras', () => {
    let s: EngineState = handleMessage(initialState(), { t: 'new', cfg }).state;
    s = { ...s, world: startChain(s.world!, 'noteringsboomen') };
    s = handleMessage(s, { t: 'tick', days: 125 }).state;
    s = { ...s, world: { ...s.world!, dilemmas: [] } };
    const v = view(handleMessage(s, { t: 'speed', daysPerMinute: 0 }).out);
    expect(v.learning.pendingReflection?.chainId).toBe('noteringsboomen');
    const r = handleMessage(s, { t: 'action', a: { type: 'reflect', id: v.learning.pendingReflection!.id, answers: ['x', '', ''] } });
    expect(view(r.out).learning.pendingReflection).toBeUndefined();
  });

  it('en ny reflektion pausar tiden', () => {
    let s: EngineState = handleMessage(initialState(), { t: 'new', cfg }).state;
    const w = s.world!;
    s = { ...s, world: { ...w, dilemmas: [], chains: [{ id: 'noteringsboomen', startDay: w.day - 119, step: 3, done: false, indexStart: 1, worthStart: 1e8 }] } };
    s = handleMessage(s, { t: 'speed', daysPerMinute: 20 }).state;
    s = handleMessage(s, { t: 'subtick', dt: 3200 }).state;
    expect(L(s.world!).reflections.some((r) => r.chainId === 'noteringsboomen')).toBe(true);
    expect(s.speed).toBe(0);
  });

  it('kurslarm prövas mot stängningskursen (samma regel vid omspelning av klassrumsspel)', () => {
    let s: EngineState = handleMessage(initialState(), { t: 'new', cfg }).state;
    const p = s.world!.companies.find((c) => c.id === 'fx-pol')!.price;
    s = handleMessage(s, { t: 'action', a: { type: 'alert', companyId: 'fx-pol', kind: 'över', price: p * 0.5 } }).state;
    s = handleMessage(s, { t: 'speed', daysPerMinute: 20 }).state;
    s = handleMessage(s, { t: 'subtick', dt: 250 }).state;
    expect(s.world!.intraday).toBeDefined();
    expect(L(s.world!).alerts).toHaveLength(1);
    const day = s.world!.day;
    for (let i = 0; i < 20 && s.world!.day === day; i++) s = handleMessage(s, { t: 'subtick', dt: 1000 }).state;
    expect(s.world!.day).toBe(day + 1);
    expect(L(s.world!).alerts).toHaveLength(0);
  });
});
