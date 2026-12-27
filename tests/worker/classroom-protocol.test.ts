import { describe, it, expect } from 'vitest';
import { handleMessage, initialState, type EngineState } from '../../src/worker/protocol';
import { encodeCode, decodeCode, codeToConfig } from '../../src/classroom/code';
import { TRADING_DAYS_PER_YEAR } from '../../src/engine/types';
import type { World } from '../../src/engine/types';

const code = encodeCode({ seed: 77, capital: 1e8, ai: 1, aiDifficulty: 'normal', playerDifficulty: 'normal', years: 1, events: 1 });
const cfg = codeToConfig(decodeCode(code) as never, code, 'Elev');
const send = (s: EngineState, m: Parameters<typeof handleMessage>[1]) => handleMessage(s, m);

describe('klassrumsspel i protokollet', () => {
  it('spelet slutar efter kodens längd och går inte att fortsätta', () => {
    let s = send(initialState(), { t: 'new', cfg }).state;
    const w0 = s.world as World;
    s = { ...s, world: { ...w0, day: TRADING_DAYS_PER_YEAR - 2 } };
    s = send(s, { t: 'tick', days: 5 }).state;
    expect(s.world!.status).toBe('slut');
    expect(s.world!.day).toBe(TRADING_DAYS_PER_YEAR);
    const r = send(s, { t: 'continue' });
    expect(r.out[0]).toEqual({ t: 'error', message: expect.stringMatching(/slut/) });
    expect(r.state.world!.status).toBe('slut');
  });

  it('result ger en resultatfil och verify verifierar den', () => {
    let s = send(initialState(), { t: 'new', cfg }).state;
    s = send(s, { t: 'tick', days: 3 }).state;
    const r = send(s, { t: 'result' });
    const msg = r.out[0];
    expect(msg.t).toBe('result');
    if (msg.t !== 'result') return;
    expect(msg.file.code).toBe(code);
    const v = send(initialState(), { t: 'verify', file: msg.file, code, index: 4 });
    expect(v.out[0]).toMatchObject({ t: 'verified', index: 4, result: { status: 'verifierad', player: 'Elev' } });
  });

  it('result utan klassrumsspel ger ett fel', () => {
    const { classroom: _c, ...plain } = cfg;
    const s = send(initialState(), { t: 'new', cfg: plain }).state;
    expect(send(s, { t: 'result' }).out[0]).toMatchObject({ t: 'error' });
  });

  it('verify av skräp ger ogiltig utan att krascha', () => {
    expect(send(initialState(), { t: 'verify', file: 'skräp', index: 0 }).out[0]).toMatchObject({ t: 'verified', result: { status: 'ogiltig' } });
  });
});
