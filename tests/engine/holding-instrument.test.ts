import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { tradeDeriv } from '../../src/engine/instruments/trading';
import { optionKey, expiries, strikes } from '../../src/engine/instruments/options';
import { futureKey, futureExpiries } from '../../src/engine/instruments/futures';
import { corpInstrumentTax, FUND_SCHABLON } from '../../src/engine/holdingInvest';
import { navPerUnitSEK } from '../../src/engine/instruments/funds';
import { TRADING_DAYS_PER_YEAR, type GameConfig, type World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 12, startCapitalSEK: 1e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
function holdingWorld(cash = 5e8): { w: World; h: string } {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: cash }).world;
  const h = w.accounts.find((a) => a.type === 'HOLDING')!.id;
  return { w, h };
}
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;
const stock = (w: World) => w.companies.find((c) => c.status === 'listed' && c.currency === 'SEK' && !c.fictional)!;

describe('holdingbolaget äger alla instrument', () => {
  it('kan köpa fondandelar, obligationer, köpoptioner, krypto och terminer', () => {
    const { w, h } = holdingWorld();
    const c = stock(w);
    const opt = optionKey(c.id, true, strikes(c.price)[5], expiries(w.day)[1]);
    const bond = `BND:${w.bonds[0].id}`;
    const fut = futureKey('IDX', futureExpiries(w.day)[0]);
    for (const [key, qty] of [['FND:fnd-norden', 1000], [bond, 10], [opt, 5], ['CRY:BTC', 1], [fut, 1]] as [string, number][]) {
      const r = tradeDeriv(w, h, key, qty);
      expect(r.error, key).toBeUndefined();
    }
  });

  it('får inte blanka, utfärda optioner eller handla swappar', () => {
    const { w, h } = holdingWorld();
    const c = stock(w);
    const opt = optionKey(c.id, true, strikes(c.price)[5], expiries(w.day)[1]);
    expect(tradeDeriv(w, h, opt, -5).error).toMatch(/AF-konto/);
    expect(tradeDeriv(w, h, 'FND:fnd-norden', -5).error).toMatch(/blankas/);
    expect(tradeDeriv(w, h, 'SWP:SE:2:0', 1).error).toBeTruthy();
  });

  it('terminer kräver säkerhet i kassan eftersom holdingbolaget inte får låna', () => {
    const { w, h } = holdingWorld(30_000);
    const fut = futureKey('IDX', futureExpiries(w.day)[0]);
    expect(tradeDeriv(w, h, fut, 200).error).toMatch(/säkerheten.*kassan/i);
  });

  it('vinst på instrument blir skattepliktig i bolaget', () => {
    const { w, h } = holdingWorld();
    const r1 = tradeDeriv(w, h, 'FND:fnd-norden', 1000);
    const up: World = { ...r1.world, companies: r1.world.companies.map((c) => ({ ...c, price: c.price * 1.5 })) };
    const r2 = tradeDeriv(up, h, 'FND:fnd-norden', -1000);
    expect(r2.error).toBeUndefined();
    const gain = acc(r2.world, h).realizedGainsYTD - acc(r1.world, h).realizedGainsYTD;
    expect(gain).toBeGreaterThan(0);
    expect(acc(r2.world, h).taxableYTD - acc(r1.world, h).taxableYTD).toBeCloseTo(gain, 2);
  });

  it('obligationsräntor och vinster vid förfall i dagens steg blir skattepliktiga för bolag men inte för AF', () => {
    const { w, h } = holdingWorld();
    const before: World = w;
    const after: World = { ...w, accounts: w.accounts.map((a) => (a.id === h || a.type === 'AF' ? { ...a, realizedGainsYTD: a.realizedGainsYTD + 500, dividendsYTD: a.dividendsYTD + 200 } : a)) };
    const out = corpInstrumentTax(before, after);
    expect(acc(out, h).taxableYTD - acc(w, h).taxableYTD).toBe(700);
    const af = out.accounts.find((a) => a.type === 'AF')!;
    expect(af.taxableYTD).toBe(w.accounts.find((a) => a.type === 'AF')!.taxableYTD);
  });

  it('fondandelar ger schablonintäkt på värdet vid årets början', () => {
    const { w, h } = holdingWorld();
    let x = tradeDeriv(w, h, 'FND:fnd-norden', 10_000).world;
    // Första årsskiftet: inget värde vid årets början, alltså ingen schablonintäkt.
    while (x.day < TRADING_DAYS_PER_YEAR - 1) x = { ...x, day: x.day + 1 };
    const y1 = stepDay(x);
    const base = acc(y1, h).fundBaseSEK!;
    const nav = navPerUnitSEK(y1, y1.funds.find((f) => f.id === 'fnd-norden')!);
    expect(base).toBeCloseTo(10_000 * nav, -2);
    // Andra årsskiftet: 0,4 % av värdet vid årets början läggs till underlaget och beskattas med 20,6 %.
    const z: World = { ...y1, day: 2 * TRADING_DAYS_PER_YEAR - 1 };
    const zeroBase: World = { ...z, accounts: z.accounts.map((a) => (a.id === h ? { ...a, fundBaseSEK: 0 } : a)) };
    const diff = acc(stepDay(zeroBase), h).cashSEK - acc(stepDay(z), h).cashSEK;
    expect(FUND_SCHABLON).toBe(0.004);
    expect(diff).toBeCloseTo(base * FUND_SCHABLON * 0.206, 0);
  });
});
