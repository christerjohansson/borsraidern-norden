import { describe, it, expect } from 'vitest';
import { encodeCode, decodeCode, codeToConfig, normalizeCode } from '../../src/classroom/code';
import { buildResult, verifyResult } from '../../src/classroom/result';
import { handleMessage, initialState, type EngineState } from '../../src/worker/protocol';
import { modHash, validateMod, type ModFile } from '../../src/mods/schema';
import example from '../../docs/moddar/exempel-modd.json';
import type { Action, World } from '../../src/engine/types';

const params = { seed: 123_456, capital: 1e8 as const, ai: 2 as const, aiDifficulty: 'normal' as const, playerDifficulty: 'lätt' as const, years: 3, events: 1 as const };
const send = (s: EngineState, m: Parameters<typeof handleMessage>[1]) => handleMessage(s, m).state;
const act = (s: EngineState, a: Action) => send(s, { t: 'action', a });
const W = (s: EngineState) => s.world as World;
const mod = (validateMod(example) as { mod: ModFile }).mod;

function play(code: string, withMod?: ModFile): World {
  const p = decodeCode(code);
  if ('error' in p) throw new Error(p.error);
  let s = send(initialState(), withMod ? { t: 'new', cfg: codeToConfig(p, code, 'Elev'), mod: withMod } : { t: 'new', cfg: codeToConfig(p, code, 'Elev') });
  s = send(s, { t: 'tick', days: 4 });
  const c = W(s).companies.find((x) => x.status === 'listed' && x.list === 'Large' && x.currency === 'SEK' && !x.bank)!;
  const cls = c.shareClasses.find((x) => x.listed)!.cls;
  s = act(s, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 2000 });
  s = send(s, { t: 'tick', days: 20 });
  s = act(s, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: -1000 });
  s = send(s, { t: 'tick', days: 10 });
  return W(s);
}

describe('startkod', () => {
  it('koda och avkoda ger samma värden', () => {
    const code = encodeCode(params);
    expect(code).toMatch(/^MS1-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(decodeCode(code)).toEqual({ ...params, modHash: undefined, modOnly: false });
    const withMod = encodeCode({ ...params, modHash: modHash(mod), modOnly: true });
    expect(decodeCode(withMod)).toMatchObject({ modHash: modHash(mod).slice(0, 3), modOnly: true });
  });

  it('gemener, mellanslag och förväxlingsbara tecken tolereras', () => {
    const code = encodeCode(params);
    expect(decodeCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).toEqual(decodeCode(code));
    expect(normalizeCode(code.toLowerCase())).toBe(code);
  });

  it('en ändrad bokstav ger fel kontrollsiffra', () => {
    const code = encodeCode(params);
    const i = 6;
    const bad = code.slice(0, i) + (code[i] === '0' ? '1' : '0') + code.slice(i + 1);
    expect(decodeCode(bad)).toEqual({ error: expect.stringMatching(/kontroll/i) });
    expect(decodeCode('hej')).toEqual({ error: expect.any(String) });
  });

  it('koden blir ett klassrumsspel med rätt inställningar', () => {
    const code = encodeCode(params);
    const cfg = codeToConfig(decodeCode(code) as never, code, 'Elev');
    expect(cfg).toMatchObject({ seed: 123_456, startCapitalSEK: 1e8, aiCount: 2, aiDifficulty: 'normal', playerDifficulty: 'lätt', eventFrequency: 1, playerName: 'Elev', mode: 'sandlåda', classroom: { code, years: 3 } });
  });
});

describe('resultatfil och verifiering', () => {
  const code = encodeCode(params);
  const live = play(code);
  const result = buildResult(live);

  it('ett ärligt resultat blir verifierat med nyckeltal från omspelningen', () => {
    expect(result.log.length).toBe(2);
    const v = verifyResult(result, code);
    expect(v.status).toBe('verifierad');
    expect(v.wealthSEK).toBe(result.claimed.wealthSEK);
    expect(v.trades).toBe(2);
    expect(Number.isFinite(v.vsIndex)).toBe(true);
  });

  it('ett resultat som laddas ner mitt under en börsdag verifieras också', () => {
    const p = decodeCode(code) as never;
    let s = send(initialState(), { t: 'new', cfg: codeToConfig(p, code, 'Elev') });
    s = send(s, { t: 'speed', daysPerMinute: 20 });
    s = send(s, { t: 'subtick', dt: 4000 });
    const c = W(s).companies.find((x) => x.status === 'listed' && x.list === 'Large' && x.currency === 'SEK' && !x.bank)!;
    s = act(s, { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 100 });
    s = send(s, { t: 'subtick', dt: 1000 });
    expect(W(s).intraday).toBeDefined();
    expect(verifyResult(buildResult(W(s)), code).status).toBe('verifierad');
  });

  it('en ändrad förmögenhet blir avviker', () => {
    expect(verifyResult({ ...result, claimed: { ...result.claimed, wealthSEK: result.claimed.wealthSEK + 1_000_000 } }, code).status).toBe('avviker');
  });

  it('en borttagen loggpost blir avviker', () => {
    expect(verifyResult({ ...result, log: result.log.slice(0, 1) }, code).status).toBe('avviker');
  });

  it('en annan kod blir fel kod', () => {
    const other = encodeCode({ ...params, seed: 99 });
    expect(verifyResult(result, other).status).toBe('fel kod');
  });

  it('en trasig fil blir ogiltig', () => {
    expect(verifyResult({ ...result, format: 'x' } as never).status).toBe('ogiltig');
    expect(verifyResult({ ...result, log: [{ day: 'x' }] } as never, code).status).toBe('ogiltig');
  });

  it('modd: rätt modd verifieras, fel modd blir ogiltig', () => {
    const mcode = encodeCode({ ...params, modHash: modHash(mod), modOnly: false });
    const r = buildResult(play(mcode, mod));
    expect(r.mod?.companies).toHaveLength(5);
    expect(verifyResult(r, mcode).status).toBe('verifierad');
    const other = { ...mod, companies: mod.companies.map((c, i) => (i === 0 ? { ...c, revenue: c.revenue * 2 } : c)) };
    expect(verifyResult({ ...r, mod: other }, mcode).status).toBe('ogiltig');
  });
});
