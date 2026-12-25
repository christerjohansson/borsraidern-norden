import { describe, it, expect } from 'vitest';
import { handleMessage, initialState, type EngineState } from '../../src/worker/protocol';
import { ALL_COMPANIES } from '../../src/data/companies';

const cfg = { mode: 'sandlåda' as const, seed: 32, startCapitalSEK: 1e8, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };
function fresh(): EngineState {
  let s = handleMessage(initialState(ALL_COMPANIES.slice(0, 40)), { t: 'new', cfg }).state;
  s = handleMessage(s, { t: 'speed', daysPerMinute: 1 }).state;
  return s;
}
const sub = (s: EngineState, n: number) => { for (let i = 0; i < n; i++) s = handleMessage(s, { t: 'subtick', dt: 250 }).state; return s; };

describe('tid i workern', () => {
  it('1× = en börsdag per minut (240 uppdateringar à 250 ms)', () => {
    const s0 = fresh();
    const s = sub(s0, 240);
    expect(s.world!.day).toBe(s0.world!.day + 1);
    expect(s.world!.intraday).toBeUndefined();
    const half = sub(s0, 120);
    expect(half.world!.day).toBe(s0.world!.day + 1);
    const out = handleMessage(half, { t: 'subtick', dt: 250 }).out[0];
    expect(out.t === 'snapshot' && out.view.clock).toBe('13:17');
  });
  it('order under dagen genomförs till intradagskursen', () => {
    const s = sub(fresh(), 100);
    const c = s.world!.companies.find((x) => x.list === 'Large')!;
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    const r = handleMessage(s, { t: 'action', a: { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 100 } });
    const pos = r.state.world!.accounts.find((a) => a.id === 'p-af')!.positions.find((p) => p.companyId === c.id)!;
    expect(Math.abs(pos.avgCost / c.price - 1)).toBeLessThan(0.01);
    expect(c.price).not.toBe(s.world!.intraday!.to[c.id]);
  });
  it('nästa kvartal mitt på dagen avslutar dagen först, inga dubbla dagar', () => {
    const s = sub(fresh(), 120);
    const d = s.world!.day;
    const q = handleMessage(s, { t: 'skipQuarter' }).state;
    expect(q.world!.day).toBe(d + 63);
    expect(q.world!.intraday).toBeUndefined();
  });
  it('paus stoppar klockan', () => {
    let s = sub(fresh(), 50);
    s = handleMessage(s, { t: 'speed', daysPerMinute: 0 }).state;
    const f = s.world!.intraday!.f;
    s = sub(s, 10);
    expect(s.world!.intraday!.f).toBe(f);
  });
});

describe('etiska dilemman pausar', () => {
  it('ett öppet dilemma sätter hastigheten till paus', () => {
    const s = fresh();
    const w = { ...s.world!, dilemmas: [{ id: 'd1', kind: 'insider', title: 'T', text: 'X', options: [{ id: 'a', label: 'A', legal: true }], createdDay: 0 }] };
    const r = handleMessage({ ...s, world: w }, { t: 'subtick', dt: 250 });
    expect(r.state.speed).toBe(0);
  });
});
