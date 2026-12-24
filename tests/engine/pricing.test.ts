import { describe, it, expect } from 'vitest';
import { fairValuePerShare, stepPrice, MIN_PRICE } from '../../src/engine/pricing';
import { initCompany } from '../../src/engine/company';
import { createRng } from '../../src/engine/rng';
import { seed, macroWith } from './helpers';

const std = (xs: number[]) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); };

describe('kursbildning', () => {
  it('kursen dras mot verkligt värde', () => {
    const m = macroWith(0.02);
    const c0 = initCompany(seed());
    const fair = fairValuePerShare(c0, m);
    let c = { ...c0, price: fair * 0.5 };
    const rng = createRng(7);
    for (let i = 0; i < 250; i++) c = { ...c, price: stepPrice(c, fair, m, rng, 0) };
    expect(Math.abs(c.price / fair - 1)).toBeLessThan(0.2);
  });
  it('First North är mer volatilt än Large Cap', () => {
    const m = macroWith(0.02);
    const vol = (list: 'Large' | 'FirstNorth') => {
      let c = initCompany(seed({ list }));
      const fair = fairValuePerShare(c, m);
      const rng = createRng(11);
      const rets: number[] = [];
      for (let i = 0; i < 500; i++) { const p = stepPrice(c, fair, m, rng, 0); rets.push(Math.log(p / c.price)); c = { ...c, price: p }; }
      return std(rets);
    };
    expect(vol('FirstNorth')).toBeGreaterThan(vol('Large'));
  });
  it('köptryck lyfter illikvida bolag mer', () => {
    const m = macroWith(0.02);
    const lift = (list: 'Large' | 'FirstNorth') => {
      const c = initCompany(seed({ list }));
      const fair = fairValuePerShare(c, m);
      const a = stepPrice(c, fair, m, createRng(1), 0);
      const b = stepPrice(c, fair, m, createRng(1), 0.002);
      return b / a;
    };
    expect(lift('FirstNorth')).toBeGreaterThan(lift('Large'));
    expect(lift('Large')).toBeGreaterThan(1);
  });
  it('högre ränta ger lägre verkligt värde', () => {
    const c = initCompany(seed());
    expect(fairValuePerShare(c, macroWith(0.02, 0.06))).toBeLessThan(fairValuePerShare(c, macroWith(0.02, 0.01)));
  });
  it('kursen blir aldrig negativ eller NaN vid ihållande panik', () => {
    const m = macroWith(-0.05);
    m.sentiment = -1;
    let c = { ...initCompany(seed({ list: 'FirstNorth' })), ttmEbit: -5e9 };
    const fair = fairValuePerShare(c, m);
    const rng = createRng(2);
    for (let i = 0; i < 500; i++) { c = { ...c, price: stepPrice(c, fair, m, rng, -0.01) }; expect(Number.isFinite(c.price)).toBe(true); expect(c.price).toBeGreaterThanOrEqual(MIN_PRICE); }
  });
});

import { ALL_COMPANIES } from '../../src/data/companies';
import { initialMacro } from '../../src/engine/macro';
describe('kalibrering mot verkliga bolag', () => {
  it('startkursen ligger nära verkligt värde för de flesta bolag', () => {
    const m = initialMacro();
    const ratios = ALL_COMPANIES.map((s) => { const c = initCompany(s); return fairValuePerShare(c, m) / c.price; }).sort((a, b) => a - b);
    const median = ratios[Math.floor(ratios.length / 2)];
    expect(median).toBeGreaterThan(0.75);
    expect(median).toBeLessThan(1.35);
    const within = ratios.filter((r) => r > 0.5 && r < 2).length / ratios.length;
    expect(within).toBeGreaterThan(0.8);
  });
});
