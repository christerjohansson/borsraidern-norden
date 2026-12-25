import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, HUMAN_ID } from '../../src/engine/world';
import { addHeat, stepSupervision, tradingBanned, CLOSED_PERIOD } from '../../src/engine/supervision';
import { makeDilemma, applyChoice } from '../../src/engine/capital/ethics';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const me = (w: World) => w.players.find((p) => p.id === HUMAN_ID)!;
const steps = (w0: World, n: number) => { let w = w0; for (let i = 0; i < n; i++) w = stepSupervision({ ...w, day: w.day + 1 }); return w; };

describe('tillsynsmätaren', () => {
  it('brev vid 30, utredning vid 55 och handelsförbud vid 80', () => {
    let w = addHeat(createWorld(cfg), HUMAN_ID, 31, 'test');
    expect(me(w).heatStage).toBe(1);
    expect(w.news.at(-1)?.title).toMatch(/Brev från Finansinspektionen/);
    w = addHeat(w, HUMAN_ID, 25, 'test');
    expect(me(w).heatStage).toBe(2);
    expect(me(w).investigationUntil).toBe(w.day + 42);
    w = addHeat(w, HUMAN_ID, 30, 'test');
    expect(me(w).heatStage).toBe(3);
    expect(tradingBanned(w, HUMAN_ID)).toBe(true);
  });

  it('handelsförbud nekar order men inte bud', () => {
    const w = addHeat(createWorld(cfg), HUMAN_ID, 90, 'test');
    const c = w.companies.find((x) => x.list === 'Large')!;
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    expect(applyAction(w, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 10 }).error).toMatch(/handelsförbud/i);
    const bid = applyAction(w, { type: 'offer', offer: { bidder: HUMAN_ID, accountId: 'p-af', companyId: c.id, pricePerShare: c.price * 1.3, consideration: 'kontant', minAcceptance: 0.9 } });
    expect(bid.error ?? '').not.toMatch(/handelsförbud/i);
  });

  it('utredningen slutar med sanktionsavgift när mätaren fortfarande är hög', () => {
    let w = addHeat(createWorld(cfg), HUMAN_ID, 70, 'test');
    const cash = w.accounts.find((a) => a.id === 'p-af')!.cashSEK;
    w = steps(w, 43);
    expect(w.accounts.find((a) => a.id === 'p-af')!.cashSEK).toBeLessThan(cash - 1e6);
    expect(w.news.some((n) => /sanktionsavgift/i.test(n.title))).toBe(true);
  });

  it('sjunker 0,2 per dag och svår skalar ökningen med 1,4', () => {
    let w = addHeat(createWorld(cfg), HUMAN_ID, 20, 'test');
    w = steps(w, 10);
    expect(me(w).heat).toBeCloseTo(18, 5);
    const hard = addHeat(createWorld({ ...cfg, playerDifficulty: 'svår' }), HUMAN_ID, 10, 'test');
    expect(me(hard).heat).toBeCloseTo(14, 5);
  });

  it('insiderdilemmat höjer mätaren med 30', () => {
    let w = makeDilemma(createWorld(cfg), 'insider', 0.5);
    w = applyChoice(w, w.dilemmas[0].id, 'kop', false);
    expect(me(w).heat).toBe(30);
  });

  it('handel i det egna bolaget under stängd period höjer mätaren', () => {
    let w = createWorld(cfg);
    const c = w.companies.find((x) => x.list === 'Large')!;
    w = { ...w, day: 63 * 3 - CLOSED_PERIOD + 2, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)) };
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    const r = applyAction(w, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 100 });
    expect(r.error).toBeUndefined();
    expect(me(r.world).heat).toBe(8);
  });
});
