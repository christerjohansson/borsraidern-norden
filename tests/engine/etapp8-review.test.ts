import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { handleMessage, initialState, type EngineState } from '../../src/worker/protocol';
import { encodeCode, decodeCode, codeToConfig } from '../../src/classroom/code';
import { buildResult, verifyResult } from '../../src/classroom/result';
import { replay, worldHash } from '../../src/classroom/replay';
import { validateMod, modHash, type ModFile } from '../../src/mods/schema';
import { validateWorld } from '../../src/save/validate';
import { netWorthSEK } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { TRADING_DAYS_PER_YEAR } from '../../src/engine/types';
import example from '../../docs/moddar/exempel-modd.json';
import type { Action, LogEntry, World } from '../../src/engine/types';

const params = { seed: 4321, capital: 1e8 as const, ai: 1 as const, aiDifficulty: 'normal' as const, playerDifficulty: 'normal' as const, years: 1, events: 1 as const };
const code = encodeCode(params);
const cfg = codeToConfig(decodeCode(code) as never, code, 'Elev');
const send = (s: EngineState, m: Parameters<typeof handleMessage>[1]) => handleMessage(s, m);
const W = (s: EngineState) => s.world as World;
const big = (w: World) => w.companies.find((c) => c.status === 'listed' && c.list === 'Large' && c.currency === 'SEK' && !c.bank)!;
/** En förfalskare kan räkna fram kontrollsumman med den publika omspelningen. */
function forge(r: ReturnType<typeof buildResult>, log: LogEntry[], finalDay: number) {
  try {
    const w = replay(cfg, ALL_COMPANIES, undefined, log, finalDay);
    return { ...r, log, finalDay, finalF: w.intraday?.f ?? 1, claimed: { wealthSEK: Math.round(netWorthSEK(w, 'p')), hash: worldHash(w) } };
  } catch { return { ...r, log, finalDay }; }
}
const endState = () => {
  let s = send(initialState(), { t: 'new', cfg }).state;
  s = { ...s, world: { ...W(s), day: TRADING_DAYS_PER_YEAR - 2 } };
  return s;
};

describe('v0.8 – rättningar efter granskningen', () => {
  it('C1: en förfalskad logg med continue efter slutet och fler dagar verifieras inte', () => {
    const s = endState();
    const live = send(s, { t: 'tick', days: 5 }).state;
    expect(W(live).status).toBe('slut');
    const honest = buildResult({ ...W(live), log: [] });
    // Förfalskning: continue efter slutet och en affär dag 253.
    const c = big(W(live));
    const forged: LogEntry[] = [
      { day: TRADING_DAYS_PER_YEAR, f: 1, a: { type: 'continue' } },
      { day: TRADING_DAYS_PER_YEAR + 1, f: 1, a: { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 10 } },
    ];
    expect(verifyResult(forge(honest, forged, TRADING_DAYS_PER_YEAR), code).status).not.toBe('verifierad');
  });

  it('C1: en förfalskad affär på en motspelares konto eller med fel ägare nekas vid omspelning', () => {
    const s = send(initialState(), { t: 'new', cfg }).state;
    const w = W(s);
    const c = big(w);
    const ai = w.accounts.find((a) => a.ownerId !== 'p')!;
    const r = buildResult(w);
    const forged1: LogEntry[] = [{ day: 0, f: 1, a: { type: 'order', accountId: ai.id, companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 10 } }];
    expect(verifyResult(forge(r, forged1, 3), code).status).not.toBe('verifierad');
    const forged2: LogEntry[] = [{ day: 0, f: 1, a: { type: 'startFund', name: 'X', seedSEK: 1e7, owner: ai.ownerId } as Action }];
    const v2 = verifyResult(forge(r, forged2, 3), code);
    expect(v2.status).not.toBe('verifierad');
  });

  it('C1: en logg som går bakåt i tiden eller där slutdagen inte stämmer verifieras inte', () => {
    let s = send(initialState(), { t: 'new', cfg }).state;
    s = send(s, { t: 'tick', days: 10 }).state;
    const c = big(W(s));
    s = send(s, { t: 'action', a: { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 10 } }).state;
    s = send(s, { t: 'tick', days: 3 }).state;
    const r = buildResult(W(s));
    expect(verifyResult(r, code).status).toBe('verifierad');
    expect(verifyResult(forge(r, [...r.log, { ...r.log[0], day: 2 }], r.finalDay), code).status).not.toBe('verifierad');
    // Slutdagen i filen måste stämma med omspelningen.
    expect(verifyResult({ ...forge(r, r.log, r.finalDay), finalDay: r.finalDay - 1 }, code).status).not.toBe('verifierad');
  });

  it('I1: en sparfil från ett avslutat klassrumsspel kan läsas in', () => {
    const live = send(endState(), { t: 'tick', days: 5 }).state;
    expect(() => validateWorld(JSON.parse(JSON.stringify(W(live))))).not.toThrow();
  });

  it('I2: åtgärder nekas när klassrumsspelet är slut', () => {
    const live = send(endState(), { t: 'tick', days: 5 }).state;
    const c = big(W(live));
    const r = send(live, { t: 'action', a: { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 10 } });
    expect(r.out[0]).toEqual({ t: 'error', message: expect.stringMatching(/slut/) });
  });

  it('I3: läraren jämför moddens hela kontrollsumma', () => {
    const mod = (validateMod(example) as { mod: ModFile }).mod;
    const mcode = encodeCode({ ...params, modHash: modHash(mod) });
    let s = send(initialState(), { t: 'new', cfg: codeToConfig(decodeCode(mcode) as never, mcode, 'Elev'), mod }).state;
    s = send(s, { t: 'tick', days: 3 }).state;
    const r = buildResult(W(s));
    expect(verifyResult(r, mcode, ALL_COMPANIES, modHash(mod)).status).toBe('verifierad');
    expect(verifyResult(r, mcode, ALL_COMPANIES, 'ZZZZZZZZ').status).toBe('ogiltig');
  });

  it('I6: ärvda nycklar och fel typ för bransch och land nekas', () => {
    const base = JSON.parse(JSON.stringify(example));
    for (const bad of [{ sector: 'constructor' }, { sector: '__proto__' }, { sector: 'toString' }, { country: ['SE'] }, { currency: ['SEK'] }]) {
      const m = { ...base, companies: [{ ...base.companies[0], ...bad }] };
      expect('errors' in validateMod(m), JSON.stringify(bad)).toBe(true);
    }
  });

  it('M1: slutförmögenheten beror inte på spelhastigheten (dagen stängs vid slutet)', () => {
    let a = send(endState(), { t: 'speed', daysPerMinute: 20 }).state;
    for (let i = 0; i < 10 && W(a).status === 'pågår'; i++) a = send(a, { t: 'subtick', dt: 3000 }).state;
    const b = send(endState(), { t: 'tick', days: 5 }).state;
    expect(W(a).status).toBe('slut');
    expect(W(a).intraday).toBeUndefined();
    expect(worldHash(W(a))).toBe(worldHash(W(b)));
  });

  it('M3: verify som kastar fel ger ogiltig i stället för att hänga', () => {
    const r = send(initialState(), { t: 'verify', file: { format: 'borsraidern-resultat', version: 1, code, claimed: {}, log: [], finalDay: 0, get player() { throw new Error('x'); } }, index: 1 });
    expect(r.out[0]).toMatchObject({ t: 'verified', index: 1, result: { status: 'ogiltig' } });
  });

  it('kurslarm som löser ut ger samma värld vid omspelning, även när taket på 20 larm nås', () => {
    let s = send(initialState(), { t: 'new', cfg }).state;
    const c = big(W(s));
    for (let i = 0; i < 20; i++) s = send(s, { t: 'action', a: { type: 'alert', companyId: c.id, kind: 'över', price: c.price * 0.5 } }).state;
    s = send(s, { t: 'speed', daysPerMinute: 20 }).state;
    s = send(s, { t: 'subtick', dt: 4500 }).state;
    expect(L(W(s)).alerts).toHaveLength(0);
    s = send(s, { t: 'action', a: { type: 'alert', companyId: c.id, kind: 'över', price: c.price * 2 } }).state;
    s = send(s, { t: 'subtick', dt: 2000 }).state;
    const live = W(s);
    const re = replay(live.config, ALL_COMPANIES, live.modFile, live.log!, live.day, live.intraday?.f ?? 1);
    expect(worldHash(re)).toBe(worldHash(live));
  });
});
