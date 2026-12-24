import { describe, it, expect } from 'vitest';
import { handleMessage, initialState } from '../../src/worker/protocol';
import type { GameConfig } from '../../src/engine/types';
import { ALL_COMPANIES } from '../../src/data/companies';

const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'T' };
const seeds = ALL_COMPANIES.slice(0, 30);

describe('worker-protokoll', () => {
  it('new ger en ögonblicksbild', () => {
    const { out, state } = handleMessage(initialState(seeds), { t: 'new', cfg });
    expect(out[0].t).toBe('snapshot');
    expect(state.world?.day).toBe(0);
    if (out[0].t === 'snapshot') { expect(out[0].view.companies.length).toBe(30); expect(out[0].view.myAccounts.length).toBe(2); }
  });
  it('ogiltig order ger svenskt fel och oförändrad värld', () => {
    let s = handleMessage(initialState(seeds), { t: 'new', cfg }).state;
    const before = JSON.stringify(s.world);
    const r = handleMessage(s, { t: 'action', a: { type: 'order', accountId: 'p-af', companyId: seeds[0].id, cls: 'NOPE', qty: 10 } });
    expect(r.out.some((o) => o.t === 'error' && /handlas inte/.test(o.message))).toBe(true);
    expect(JSON.stringify(r.state.world)).toBe(before);
  });
  it('skipQuarter flyttar fram 63 dagar', () => {
    let s = handleMessage(initialState(seeds), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'skipQuarter' }).state;
    expect(s.world?.day).toBe(63);
  });
  it('companyDetail returnerar historik och ägare', () => {
    let s = handleMessage(initialState(seeds), { t: 'new', cfg }).state;
    s = handleMessage(s, { t: 'tick', days: 5 }).state;
    const r = handleMessage(s, { t: 'company', id: seeds[0].id });
    const d = r.out.find((o) => o.t === 'companyDetail');
    expect(d).toBeTruthy();
    if (d && d.t === 'companyDetail') expect(d.detail.history.length).toBe(6);
  });
});

describe('felhantering i workern (#7)', () => {
  it('trasig värld vid load ger fel och lämnar tillståndet orört', () => {
    const s = handleMessage(initialState(seeds), { t: 'new', cfg }).state;
    const r = handleMessage(s, { t: 'load', world: { version: 1 } as never });
    expect(r.out.some((o) => o.t === 'error')).toBe(true);
    expect(r.state.world).toBe(s.world);
  });
});
