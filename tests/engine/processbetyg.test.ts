import { describe, it, expect } from 'vitest';
import { createWorld } from '../../src/engine/world';
import { processGrade } from '../../src/engine/grade';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 71, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const w0 = createWorld(cfg);
const listed = w0.companies.filter((c) => c.status === 'listed' && c.currency === 'SEK').slice(0, 10);
const pos = (c: CompanyState, valueSEK: number) => ({ companyId: c.id, cls: c.shareClasses.find((s) => s.listed)!.cls, qty: Math.floor(valueSEK / c.price), avgCost: c.price });
const withAf = (patch: Partial<World['accounts'][number]>): World => ({ ...w0, accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, ...patch } : a)) });
const lp = (w: World, patch: object): World => ({ ...w, players: w.players.map((p) => (p.id === 'p' ? { ...p, learning: { ...p.learning!, ...patch } } : p)) });

describe('processbetyg', () => {
  it('utan innehav finns inget att bedöma: spridning och totalbetyg saknas', () => {
    const g = processGrade(w0, 'p');
    expect(g.diversification).toBeNull();
    expect(g.total).toBeNull();
  });
  it('en indexfond räknas som spridd och värderas till dagens kurs', () => {
    const f = w0.funds.find((x) => x.id === 'fnd-norden')!;
    const w = withAf({ cashSEK: 0, derivs: [{ key: 'FND:fnd-norden', kind: 'fund' as const, qty: 1000, avgCost: 1 }] });
    const g = processGrade(w, 'p');
    expect(g.diversification).toBeGreaterThan(80);
    expect(f.kind).toBe('index');
  });
  it('spridning: tio lika stora innehav ger högt betyg, ett enda ger lågt', () => {
    const spread = processGrade(withAf({ cashSEK: 0, positions: listed.map((c) => pos(c, 1e7)) }), 'p');
    const one = processGrade(withAf({ cashSEK: 0, positions: [pos(listed[0], 1e8)] }), 'p');
    expect(spread.diversification).toBeGreaterThan(80);
    expect(one.diversification).toBeLessThan(10);
  });
  it('risk: hög belåning och stora fall sänker betyget', () => {
    const calm = processGrade(w0, 'p');
    const levered = processGrade(withAf({ loanSEK: 6e7, positions: [pos(listed[0], 1.6e8)] }), 'p');
    const crash = processGrade(lp(w0, { history: [1e8, 1.2e8, 0.6e8, 0.7e8] }), 'p');
    expect(levered.risk).toBeLessThan(calm.risk);
    expect(crash.risk).toBeLessThan(calm.risk);
  });
  it('regler: tillsyn och dåligt rykte sänker betyget', () => {
    const clean = processGrade(w0, 'p');
    const dirty = processGrade({ ...w0, players: w0.players.map((p) => (p.id === 'p' ? { ...p, heat: 60, heatStage: 2, karma: -40 } : p)) }, 'p');
    expect(clean.rules).toBe(100);
    expect(dirty.rules).toBeLessThan(30);
  });
  it('reflektion: andelen besvarade reflektioner', () => {
    const r = (answered: boolean) => ({ id: 'r', chainId: 'x', title: 't', startDay: 0, endDay: 1, me: 0, index: 0, trades: 0, questions: ['a'], lesson: '', ...(answered ? { answers: ['ja'] } : {}) });
    expect(processGrade(lp(w0, { reflections: [r(true), r(false)] }), 'p').reflection).toBe(50);
    expect(processGrade(w0, 'p').reflection).toBeNull();
  });
  it('mönster: dispositionseffekt, jaga uppgångar och överhandel upptäcks', () => {
    const trades = [
      ...Array.from({ length: 8 }, (_, i) => ({ day: i, companyId: listed[0].id, qty: -1, price: 120, avgCost: 100 })),
      ...Array.from({ length: 2 }, (_, i) => ({ day: i, companyId: listed[0].id, qty: -1, price: 80, avgCost: 100 })),
      ...Array.from({ length: 6 }, (_, i) => ({ day: i, companyId: listed[1].id, qty: 1, price: 100, avgCost: 100, chg20: 0.15 })),
    ];
    const g = processGrade(lp({ ...w0, day: 20 }, { trades }), 'p');
    expect(g.patterns).toEqual(expect.arrayContaining(['dispositionseffekt', 'jagar uppgångar', 'handlar ofta']));
    expect(processGrade(w0, 'p').patterns).toEqual([]);
  });
  it('totalen är snittet av delarna som går att bedöma', () => {
    const g = processGrade(withAf({ cashSEK: 0, positions: listed.map((c) => pos(c, 1e7)) }), 'p');
    expect(g.total).toBe(Math.round((g.diversification! + g.risk + g.rules) / 3));
  });
});
