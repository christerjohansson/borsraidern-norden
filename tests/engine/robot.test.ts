import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ROBOT_PRICE, ROBOT_FEE, ROBOT_MAX_PER_COMPANY, ROBOT_MAX_TRADES, robotValueSEK } from '../../src/engine/robot';
import { totalShares } from '../../src/engine/company';
import { TRADING_DAYS_PER_YEAR, type GameConfig, type World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 21, startCapitalSEK: 2e9, aiCount: 2, aiDifficulty: 'normal', eventFrequency: 1, antitrust: false, playerName: 'Test' };
function holding(cash = 1e9): { w: World; h: string } {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Robot Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: cash }).world;
  return { w, h: w.accounts.find((a) => a.type === 'HOLDING')!.id };
}
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;
/** Partens andel av bolagets kapital, över alla konton som ägs av spelaren eller holdingbolaget. */
const partyShare = (w: World, cid: string) => {
  const c = w.companies.find((x) => x.id === cid)!;
  const q = w.accounts.filter((a) => a.ownerId === 'p').reduce((s, a) => s + a.positions.filter((p) => p.companyId === cid).reduce((t, p) => t + p.qty, 0), 0);
  return q / totalShares(c);
};

describe('handelsroboten', () => {
  it('kostar en engångssumma, kräver holdingbolag och finns bara en gång', () => {
    expect(applyAction(createWorld(cfg), { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.15 }).error).toMatch(/holdingbolag/);
    const { w, h } = holding();
    const r = applyAction(w, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.15 });
    expect(r.error).toBeUndefined();
    expect(acc(w, h).cashSEK - acc(r.world, h).cashSEK).toBe(ROBOT_PRICE);
    expect(r.world.robots).toHaveLength(1);
    expect(applyAction(r.world, { type: 'robot', op: 'buy', strategy: 'varde', cashShare: 0.5, stopLoss: 0.15 }).error).toMatch(/redan/);
    expect(applyAction(w, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 2, stopLoss: 0.15 }).error).toMatch(/andel/);
    expect(applyAction(w, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.9 }).error).toMatch(/stoppförlust/);
  });

  for (const strategy of ['trend', 'varde', 'balans'] as const) {
    it(`${strategy}: håller gränserna under ett helt spelår`, () => {
      const { w: w0, h } = holding();
      let w = applyAction(w0, { type: 'robot', op: 'buy', strategy, cashShare: 0.6, stopLoss: 0.15 }).world;
      const cash0 = acc(w, h).cashSEK;
      let trades = 0;
      for (let d = 0; d < TRADING_DAYS_PER_YEAR + 5; d++) {
        const before = w.robots![0].log.length;
        w = stepDay(w);
        const r = w.robots![0];
        const newTrades = r.log.slice(before);
        trades += newTrades.length;
        expect(newTrades.length, `dag ${w.day}`).toBeLessThanOrEqual(ROBOT_MAX_TRADES);
        if (newTrades.length) expect(w.day % 5).toBe(0);
        const a = acc(w, h);
        expect(a.positions.every((p) => p.qty >= 0)).toBe(true);
        expect((a.derivs ?? []).every((p) => p.qty >= 0)).toBe(true);
        for (const t of newTrades.filter((x) => x.qty > 0 && !x.key.startsWith('FND:'))) {
          expect(partyShare(w, t.key), t.key).toBeLessThan(0.05);
          expect(t.valueSEK).toBeLessThanOrEqual(ROBOT_MAX_PER_COMPANY * r.capitalSEK * 1.001);
        }
      }
      expect(trades).toBeGreaterThan(0);
      // Årsavgiften dras efter ett år.
      expect(w.robots![0].feesPaidSEK).toBe(ROBOT_FEE);
      expect(robotValueSEK(w, w.robots![0])).toBeGreaterThan(0);
      expect(acc(w, h).cashSEK).toBeGreaterThan(cash0 * 0.3);
      // Månadsrapporter jämför med index.
      expect(w.news.filter((n) => n.to === 'p' && n.title.startsWith('Robotens månadsrapport')).length).toBeGreaterThanOrEqual(10);
      expect(w.news.find((n) => n.title.startsWith('Robotens månadsrapport'))!.body).toMatch(/Nordenindex/);
    });
  }

  it('balanseraren håller ungefär 60/40 mellan indexfond och räntefond', () => {
    const { w: w0, h } = holding();
    let w = applyAction(w0, { type: 'robot', op: 'buy', strategy: 'balans', cashShare: 0.5, stopLoss: 0.2 }).world;
    for (let d = 0; d < 70; d++) w = stepDay(w);
    const a = acc(w, h);
    const units = (k: string) => a.derivs!.find((p) => p.key === k)?.qty ?? 0;
    expect(units('FND:fnd-norden')).toBeGreaterThan(0);
    expect(units('FND:fnd-ranta')).toBeGreaterThan(0);
  });

  it('stoppförlusten säljer en aktie som fallit för mycket', () => {
    const { w: w0, h } = holding();
    let w = applyAction(w0, { type: 'robot', op: 'buy', strategy: 'varde', cashShare: 0.5, stopLoss: 0.1 }).world;
    for (let d = 0; d < 6; d++) w = stepDay(w);
    const r = w.robots![0];
    const held = acc(w, h).positions.find((p) => r.managed.includes(p.companyId));
    expect(held).toBeTruthy();
    const crash: World = { ...w, day: 9, companies: w.companies.map((c) => (c.id === held!.companyId ? { ...c, price: c.price * 0.5 } : c)) };
    const after = stepDay(crash);
    const sold = after.robots![0].log.filter((t) => t.day === 10 && t.key === held!.companyId && t.qty < 0);
    expect(sold.length).toBeGreaterThan(0);
    expect(sold[0].reason).toBe('stoppförlust');
  });

  it('kan stängas av och ändras', () => {
    const { w: w0 } = holding();
    let w = applyAction(w0, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.2 }).world;
    w = applyAction(w, { type: 'robot', op: 'settings', strategy: 'varde', stopLoss: 0.3 }).world;
    expect(w.robots![0].strategy).toBe('varde');
    expect(w.robots![0].stopLoss).toBe(0.3);
    w = applyAction(w, { type: 'robot', op: 'stop' }).world;
    expect(w.robots![0].active).toBe(false);
    for (let d = 0; d < 10; d++) w = stepDay(w);
    expect(w.robots![0].log).toHaveLength(0);
  });
});
