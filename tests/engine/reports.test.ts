import { describe, it, expect } from 'vitest';
import { createWorld, stepDay } from '../../src/engine/world';
import { reportOffset, reportForDividend } from '../../src/engine/reports';
import { startDay } from '../../src/engine/intraday';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 5, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const pick = (w: World) => w.companies.find((c) => c.status === 'listed' && !c.bank && c.list === 'Large')!;
const get = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const run = (w: World, toDay: number) => { while (w.day < toDay) w = stepDay(w); return w; };

describe('rapportdagar', () => {
  it('reportOffset ligger mellan 1 och 15 och är stabil', () => {
    for (const id of ['a', 'volvo-b', 'fx-pol', 'ericsson-b']) {
      const o = reportOffset(id);
      expect(o).toBeGreaterThanOrEqual(1);
      expect(o).toBeLessThanOrEqual(15);
      expect(reportOffset(id)).toBe(o);
    }
  });

  it('rapporten syns inte vid kvartalsskiftet utan på publiceringsdagen', () => {
    let w = createWorld(cfg);
    const id = pick(w).id;
    const before = get(w, id).lastReport;
    w = run(w, 63);
    const c = get(w, id);
    expect(c.lastReport).toEqual(before);
    expect(c.pendingReport?.publishDay).toBe(63 + reportOffset(id));
    expect(c.consensus).toBeDefined();
    const pending = c.pendingReport!;
    w = run(w, pending.publishDay);
    const after = get(w, id);
    expect(after.pendingReport).toBeUndefined();
    expect(after.lastReport!.netIncome).toBeCloseTo(pending.report.netIncome, 6);
    expect(after.lastReport!.surprise).toBeCloseTo(Math.max(-1, Math.min(1, (pending.report.netIncome - pending.consensus) / Math.abs(pending.consensus))), 6);
    expect(w.reportsToday!.some((r) => r.companyId === id)).toBe(true);
  });

  it('en överraskning ger kursgap vid öppning', () => {
    const w0 = createWorld(cfg);
    const c0 = pick(w0);
    const report = { day: 0, revenue: 1, ebit: 1, netIncome: 200, eps: 1, dividendPerShare: 0, surprise: 0 };
    const w1: World = { ...w0, companies: w0.companies.map((c): CompanyState => (c.id === c0.id ? { ...c, pendingReport: { report, consensus: 100, publishDay: 1 } } : c)) };
    const w = startDay(w1);
    const prev = get(w, c0.id).history.at(-2)!;
    expect(w.intraday!.from[c0.id]).toBeCloseTo(prev * 1.08, 6);
    expect(get(w, c0.id).lastReport!.surprise).toBe(1);
  });

  it('migrerad värld utan pendingReport publicerar inget dubbelt', () => {
    let w = createWorld(cfg);
    const id = pick(w).id;
    const lr = { day: -1, revenue: 1, ebit: 1, netIncome: 10, eps: 1, dividendPerShare: 2, surprise: 0 };
    w = { ...w, companies: w.companies.map((c) => (c.id === id ? { ...c, lastReport: lr } : c)) };
    w = run(w, 20);
    expect(get(w, id).lastReport).toEqual(lr);
    expect(w.news.filter((n) => n.companyId === id && /rapport/.test(n.title))).toHaveLength(0);
  });

  it('utdelningen använder bokslutet även före publicering', () => {
    const c = pick(createWorld(cfg));
    const mk = (dps: number) => ({ day: 0, revenue: 1, ebit: 1, netIncome: 1, eps: 1, dividendPerShare: dps, surprise: 0 });
    expect(reportForDividend({ ...c, lastReport: mk(1), pendingReport: { report: mk(3), consensus: 1, publishDay: 99 } })).toBe(3);
    expect(reportForDividend({ ...c, lastReport: mk(1) })).toBe(1);
    expect(reportForDividend({ ...c, lastReport: undefined })).toBe(c.dividendPerShare);
  });
});
