import { describe, it, expect } from 'vitest';
import { blackScholes, normCdf, expiries, strikes, parseOptionKey, optionKey, optionUnderlyings, optionValueSEK, historicalVol, dayOfDate } from '../../src/engine/instruments/options';
import { gameDateObj } from '../../src/media/calendar';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';

const base = { S: 100, K: 100, t: 1, r: 0.02, q: 0, sigma: 0.2 };
describe('Black–Scholes', () => {
  it('normCdf', () => { expect(normCdf(0)).toBeCloseTo(0.5, 6); expect(normCdf(1.96)).toBeCloseTo(0.975, 3); });
  it('köpoptionens pris enligt lärobok', () => { expect(blackScholes({ ...base, call: true }).price).toBeCloseTo(8.92, 1); });
  it('put-call-paritet', () => {
    const p = { ...base, q: 0.03, sigma: 0.35, K: 110 };
    const c = blackScholes({ ...p, call: true }).price, put = blackScholes({ ...p, call: false }).price;
    expect(c - put).toBeCloseTo(p.S * Math.exp(-p.q * p.t) - p.K * Math.exp(-p.r * p.t), 6);
  });
  it('delta och greker har rätt tecken', () => {
    const c = blackScholes({ ...base, call: true }), p = blackScholes({ ...base, call: false });
    expect(c.delta).toBeGreaterThan(0); expect(c.delta).toBeLessThan(1);
    expect(p.delta).toBeLessThan(0); expect(p.delta).toBeGreaterThan(-1);
    expect(c.gamma).toBeGreaterThan(0); expect(c.vega).toBeGreaterThan(0); expect(c.theta).toBeLessThan(0);
  });
  it('vid förfall är priset inre värdet', () => {
    expect(blackScholes({ ...base, S: 120, t: 0, call: true }).price).toBeCloseTo(20, 6);
    expect(blackScholes({ ...base, S: 120, t: 0, call: false }).price).toBe(0);
  });
  it('underliggande värt noll (konkurs) ger inga NaN', () => {
    const c = blackScholes({ ...base, S: 0, call: true }), p = blackScholes({ ...base, S: 0, call: false });
    expect(c.price).toBe(0); expect(p.price).toBeCloseTo(100 * Math.exp(-0.02), 6);
  });
});

describe('serier', () => {
  it('fyra förfallodagar på tredje fredagen', () => {
    const e = expiries(0);
    expect(e).toHaveLength(4);
    for (let i = 1; i < e.length; i++) expect(e[i]).toBeGreaterThan(e[i - 1]);
    for (const d of e) { const dt = gameDateObj(d); expect(dt.getUTCDay()).toBe(5); expect(dt.getUTCDate()).toBeGreaterThanOrEqual(15); expect(dt.getUTCDate()).toBeLessThanOrEqual(21); }
    expect(dayOfDate(gameDateObj(123))).toBe(123);
  });
  it('nio lösenpriser runt kursen', () => {
    const s = strikes(183);
    expect(s).toHaveLength(9);
    expect(Math.abs(s[4] - 183) / 183).toBeLessThan(0.05);
    expect(s[0]).toBeGreaterThan(183 * 0.6); expect(s[8]).toBeLessThan(183 * 1.45);
  });
  it('nycklar', () => {
    expect(parseOptionKey('OPT:se-volv:C:200:57')).toEqual({ underlying: 'se-volv', call: true, strike: 200, expiryDay: 57 });
    expect(parseOptionKey('x')).toBeNull();
    expect(optionKey('IDX', false, 1000, 40)).toBe('OPT:IDX:P:1000:40');
  });
  const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'T' }, ALL_COMPANIES);
  it('underliggande: Large Cap, 30 största Mid Cap och index', () => {
    const u = optionUnderlyings(w);
    expect(u).toContain('IDX');
    const large = w.companies.filter((c) => c.list === 'Large').length;
    expect(u.length).toBe(large + 30 + 1);
  });
  it('optionsvärde i SEK och noll efter förfall', () => {
    const c = w.companies.find((x) => x.id === 'se-volv')!;
    const e = expiries(w.day)[1];
    const k = strikes(c.price)[4];
    const v = optionValueSEK(w, optionKey(c.id, true, k, e));
    expect(v).toBeGreaterThan(0); expect(Number.isFinite(v)).toBe(true);
    expect(optionValueSEK({ ...w, day: e + 1 }, optionKey(c.id, true, k, e))).toBe(0);
    expect(historicalVol(c)).toBeGreaterThanOrEqual(0.15);
  });
});
