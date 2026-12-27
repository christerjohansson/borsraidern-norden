import { describe, it, expect } from 'vitest';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { handleMessage, initialState, buildView, companyDetail } from '../../src/worker/protocol';
import { ratesView, reportCalendar } from '../../src/worker/ratesView';
import { instrumentLabel } from '../../src/worker/instrumentsView';
import { swapKey } from '../../src/engine/instruments/swaps';
import { expiries, optionUnderlyings } from '../../src/engine/instruments/options';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 29, startCapitalSEK: 1e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const withWorld = (w: World) => ({ ...initialState(), world: w });

describe('vyer för räntor och fastigheter', () => {
  it('räntevyn visar fem centralbanker med bana, bostadspriser och swappar', () => {
    const w = createWorld(cfg);
    const v = ratesView(w);
    expect(v.banks).toHaveLength(5);
    const se = v.banks.find((b) => b.country === 'SE')!;
    expect(se.name).toBe('Riksbanken');
    expect(se.path).toHaveLength(4);
    expect(se.daysToDecision).toBe(se.nextDecisionDay - w.day);
    expect(v.housing.SE).toEqual({ index: 100, drawdown: 0 });
    expect(v.swaps.filter((s) => s.country === 'SE').map((s) => s.years)).toEqual([2, 5, 10]);
    expect(buildView(w, 0).rates.banks).toHaveLength(5);
  });

  it('rapportkalendern sorteras på dag och visar konsensus', () => {
    let w = createWorld(cfg);
    w = { ...w, day: 63, companies: w.companies.map((c, i) => (i < 5 ? { ...c, pendingReport: { report: { day: 63, revenue: 1, ebit: 1, netIncome: 1e6, eps: 1, dividendPerShare: 0, surprise: 0 }, consensus: 9e5, publishDay: 70 - i } } : c)) };
    const cal = reportCalendar(w);
    expect(cal).toHaveLength(5);
    expect(cal.map((r) => r.day)).toEqual([...cal.map((r) => r.day)].sort((a, b) => a - b));
    expect(cal[0].consensus).toBe(9e5);
    expect(reportCalendar({ ...w, day: 80 })).toHaveLength(0);
    expect(buildView(w, 0).reportCalendar).toHaveLength(5);
    expect(buildView(w, 0).companies.find((c) => c.id === w.companies[0].id)!.pendingReportDay).toBe(70);
  });

  it('fastighetsvyn finns bara för fastighetsbolag', () => {
    const w = createWorld(cfg);
    const prop = w.companies.find((c) => c.property)!;
    const d = companyDetail(w, prop.id)!;
    expect(d.property!.ltv).toBeGreaterThan(0.39);
    expect(d.property!.ladder.length).toBeGreaterThan(0);
    expect(d.property!.breach).toBe(false);
    expect(companyDetail(w, w.companies.find((c) => !c.property)!.id)!.property).toBeUndefined();
  });

  it('styrelserummet får bolagets nuvarande bundna andel', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.property)!;
    const w = { ...w0, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)), accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: s.shares, avgCost: c.price })) } : a)) };
    const row = buildView(w, 0).boardroom.find((b) => b.companyId === c.id)!;
    expect(row.fixedShare).toBe(c.property!.fixedShare);
  });

  it('swappar får en läsbar etikett', () => {
    const w = createWorld(cfg);
    expect(instrumentLabel(w, swapKey('SE', 5, 0.0285, 0))).toMatch(/^Swap SE 5 år, fast 2,85 %/);
  });

  it('strategy, convert och dirty går igenom protokollet', () => {
    const w = createWorld(cfg);
    const u = optionUnderlyings(w).find((x) => x !== 'IDX')!;
    const s1 = handleMessage(withWorld(w), { t: 'action', a: { type: 'strategy', accountId: 'p-af', underlying: u, kind: 'straddle', expiryDay: expiries(w.day)[0], qty: 1 } });
    expect(s1.out[0].t).toBe('snapshot');
    const s2 = handleMessage(withWorld(w), { t: 'action', a: { type: 'convert', accountId: 'p-af', bondId: 'finns-inte', qty: 1 } });
    expect(s2.out[0]).toEqual({ t: 'error', message: 'Okänt konto eller obligation.' });
    const c = w.companies.find((x) => x.status === 'listed' && x.list === 'Large')!;
    const s3 = handleMessage(withWorld(w), { t: 'action', a: { type: 'dirty', kind: 'rykte', companyId: c.id, dir: 1 } });
    expect(s3.out[0].t).toBe('snapshot');
    expect(s3.state.world!.players.find((p) => p.id === HUMAN_ID)!.heat).toBeCloseTo(15, 6);
  });

  it('ett räntebesked som ändrar räntan pausar spelet', () => {
    const w0 = createWorld(cfg);
    const r0 = w0.macro.perCountry.SE.policyRate;
    const w: World = { ...w0, day: 20, centralBanks: w0.centralBanks!.map((b) => (b.country === 'SE' ? { ...b, shadowRate: r0 + 0.01 } : b)) };
    const st = { ...withWorld(w), speed: 5 as const };
    const r = handleMessage(st, { t: 'subtick', dt: (60000 / 5) * 1.5 });
    expect(r.state.world!.centralBanks!.find((b) => b.country === 'SE')!.lastDecision).toBeDefined();
    expect(r.state.speed).toBe(0);
  });
});
