import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, applyAction, stepDay, HUMAN_ID } from '../../src/engine/world';
import { behaviour, returnsVsIndex, seeConcept, logTrade } from '../../src/engine/learning';
import { startChain } from '../../src/engine/chains';
import { addHeat } from '../../src/engine/supervision';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 9, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const big = (w: World) => w.companies.find((x) => x.list === 'Large' && !x.fictional)!;
const cls = (w: World) => big(w).shareClasses.find((s) => s.listed)!.cls;

describe('lärande', () => {
  it('order loggas med pris och anskaffningsvärde', () => {
    const w0 = createWorld(cfg);
    const r = applyAction(w0, { type: 'order', accountId: 'p-af', companyId: big(w0).id, cls: cls(w0), qty: 100 });
    expect(L(r.world).trades).toHaveLength(1);
    expect(L(r.world).trades[0].qty).toBe(100);
  });

  it('räknar realiserade vinster mot förluster och flockköp', () => {
    let w = createWorld(cfg);
    const id = big(w).id;
    w = setL(w, { trades: [
      { day: 1, companyId: id, qty: -10, price: 120, avgCost: 100 },
      { day: 2, companyId: id, qty: -10, price: 130, avgCost: 100 },
      { day: 3, companyId: id, qty: -10, price: 80, avgCost: 100 },
      { day: 4, companyId: id, qty: 10, price: 100, avgCost: 100, chg20: 0.15 },
      { day: 5, companyId: id, qty: 10, price: 100, avgCost: 100, chg20: 0.02 },
    ] });
    const b = behaviour(w);
    expect(b.sells).toBe(3);
    expect(b.pgr).toBeCloseTo(1, 5);
    expect(b.plr).toBeCloseTo(1, 5);
    expect(b.chase).toBeCloseTo(0.5, 5);
    expect(L(logTrade(w, id, 5, 100, 100)).trades).toHaveLength(6);
  });

  it('förmögenhetshistorik byggs dag för dag och jämförs med index', () => {
    let w = createWorld(cfg);
    for (let i = 0; i < 5; i++) w = stepDay(w);
    expect(L(w).history.length).toBe(5);
    const r = returnsVsIndex(w);
    expect(Number.isFinite(r.me) && Number.isFinite(r.index)).toBe(true);
  });

  it('kedjeslut ger en reflektion och svar sparas', () => {
    let w = startChain(createWorld(cfg), 'noteringsboomen');
    for (let i = 0; i < 125; i++) w = stepDay(w);
    const ref = L(w).reflections.find((r) => r.chainId === 'noteringsboomen')!;
    expect(ref.questions).toHaveLength(3);
    expect(Number.isFinite(ref.index)).toBe(true);
    const r = applyAction(w, { type: 'reflect', id: ref.id, answers: ['a', 'b', 'c'] });
    expect(L(r.world).reflections.find((x) => x.id === ref.id)!.answers).toEqual(['a', 'b', 'c']);
  });

  it('begrepp läggs i kö en gång och kvitteras', () => {
    let w = seeConcept(seeConcept(createWorld(cfg), 'blankning'), 'blankning');
    expect(L(w).concepts.pending).toEqual(['blankning']);
    w = applyAction(w, { type: 'ackConcept', id: 'blankning' }).world;
    expect(L(w).concepts).toEqual({ seen: ['blankning'], pending: [] });
    expect(L(seeConcept(w, 'blankning')).concepts.pending).toEqual([]);
  });

  it('blankning och insiderhandel ger begreppskort', () => {
    const w0 = createWorld(cfg);
    const r = applyAction(w0, { type: 'order', accountId: 'p-af', companyId: big(w0).id, cls: cls(w0), qty: -100 });
    expect(L(r.world).concepts.pending).toContain('blankning');
    const w1 = addHeat(w0, HUMAN_ID, 1, 'x');
    expect(L(w1).concepts.pending).toEqual([]);
  });
});
