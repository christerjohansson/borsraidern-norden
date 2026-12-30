import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { logRivalAction, weeklyDeal, interview, powerList } from '../../src/engine/press';
import { aiRumours, ethicalExits } from '../../src/engine/rivals';
import { robotAction, stepRobots, ROBOT_FEE, ROBOT_PRICE } from '../../src/engine/robot';
import { validateMod } from '../../src/mods/schema';
import { liquidate } from '../../src/engine/capital/restructure';
import { stepFunds } from '../../src/engine/instruments/funds';
import { buildView } from '../../src/worker/protocol';
import example from '../../docs/moddar/exempel-modd.json';
import type { GameConfig, World } from '../../src/engine/types';
import type { Persona } from '../../src/data/personas';

const cfg: GameConfig = { mode: 'sandlåda', seed: 31, startCapitalSEK: 2e9, aiCount: 2, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const modPerson: Persona = { id: 'mod-person-1', name: 'Doris Dyrbar', person: 'Doris Dyrbar', country: 'FI', style: 'raider', color: '#aa3344', risk: 0.7, ethics: -0.2, sectors: ['skog'], trait: 'Köper skogsbolag', quote: 'Träd växer långsamt, priser fort.' };
function holding(cash = 1e9): { w: World; h: string } {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: cash }).world;
  return { w, h: w.accounts.find((a) => a.type === 'HOLDING')!.id };
}
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;

describe('småsakerna från granskningen av 0.13', () => {
  it('moddens motspelare får citat i veckans affär och kännetecken i intervjun', () => {
    const w0 = createWorld({ ...cfg, aiCount: 1, personas: ['mod-person-1'] }, undefined, undefined, [modPerson]);
    const w: World = { ...w0, modFile: { format: 'maktspelet-modd', version: 1, name: 'M', companies: [], personas: [modPerson] } as World['modFile'], day: 10, rivalLog: [{ day: 9, player: 'ai1', text: 'köper aktier i X för 20 Mkr', valueSEK: 2e7 }] };
    expect(weeklyDeal(w).news.at(-1)!.body).toContain('Träd växer långsamt');
    expect(interview({ ...w, day: 15 }).news.at(-1)!.body).toContain('köper skogsbolag');
  });

  it('Börsposten räknar affärens värde på det som faktiskt köptes', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK')!;
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    const a = w0.players.find((p) => p.ai)!;
    const order = { type: 'order' as const, accountId: a.ai!.accountId, companyId: c.id, cls, qty: Math.ceil(1e9 / c.price) };
    // Bara en tiondel av ordern gick igenom.
    const after: World = { ...w0, accounts: w0.accounts.map((x) => (x.id === a.ai!.accountId ? { ...x, positions: [...x.positions, { companyId: c.id, cls, qty: Math.floor(order.qty / 10), avgCost: c.price }] } : x)) };
    const e = logRivalAction(after, a.id, order, w0).rivalLog![0];
    expect(e.valueSEK).toBeCloseTo(Math.floor(order.qty / 10) * c.price, -3);
    expect(logRivalAction(w0, a.id, order, w0).rivalLog ?? []).toHaveLength(0);
  });

  it('robotens årsavgift dras även när roboten är avstängd', () => {
    const { w: w0, h } = holding();
    let w = robotAction(w0, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.2 }).world;
    w = robotAction(w, { type: 'robot', op: 'stop' }).world;
    const cash = acc(w, h).cashSEK;
    w = stepRobots({ ...w, day: 252 });
    expect(cash - acc(w, h).cashSEK).toBe(ROBOT_FEE);
    expect(w.robots![0].feesPaidSEK).toBe(ROBOT_FEE);
  });

  it('roboten kan inte köpas utan pengar kvar att handla för, och rapporten visar aldrig NaN', () => {
    const { w: wh, h: hh } = holding();
    const w0: World = { ...wh, accounts: wh.accounts.map((a) => (a.id === hh ? { ...a, cashSEK: ROBOT_PRICE } : a)) };
    expect(robotAction(w0, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.2 }).error).toMatch(/pengar kvar/);
    const { w: w1 } = holding();
    let w = robotAction(w1, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.2 }).world;
    w = { ...w, robots: w.robots!.map((r) => ({ ...r, capitalSEK: 0 })) };
    const out = stepRobots({ ...w, day: 21 });
    expect(out.news.at(-1)!.title).not.toMatch(/NaN/);
    expect(buildView(out, 0).robot!.returnPct).toBe(0);
  });

  it('roboten handlar inte fonder när ägaren har handelsförbud', () => {
    const { w: w0 } = holding();
    let w = robotAction(w0, { type: 'robot', op: 'buy', strategy: 'balans', cashShare: 0.5, stopLoss: 0.2 }).world;
    w = { ...w, day: 4, players: w.players.map((p) => (p.id === 'p' ? { ...p, tradingBanUntil: 1000 } : p)) };
    w = stepDay(w);
    expect(w.robots![0].log).toHaveLength(0);
  });

  it('roboten avvisar okända strategier', () => {
    const { w } = holding();
    expect(robotAction(w, { type: 'robot', op: 'buy', strategy: 'gissa' as never, cashShare: 0.5, stopLoss: 0.2 }).error).toMatch(/strategi/);
    const ok = robotAction(w, { type: 'robot', op: 'buy', strategy: 'trend', cashShare: 0.5, stopLoss: 0.2 }).world;
    expect(robotAction(ok, { type: 'robot', op: 'settings', strategy: 'gissa' as never }).error).toMatch(/strategi/);
  });

  it('rykten skiljer sig mellan spel med olika frön', () => {
    const run = (seed: number) => {
      const w0 = createWorld({ ...cfg, seed, personas: ['person-thorsson', 'person-sixten'] });
      const c = w0.companies.find((x) => x.status === 'listed')!;
      const hits: number[] = [];
      for (let d = 30; d < 30 + 63 * 16; d += 63) {
        const out = aiRumours({ ...w0, day: d, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)) });
        if (out.news.length > w0.news.length) hits.push(d);
      }
      return hits.join();
    };
    const runs = new Set([1, 2, 3, 4, 5].map(run));
    expect(runs.size).toBeGreaterThan(1);
  });

  it('en etisk motspelare som inte fått sälja något skriver ingen nyhet', () => {
    const w0 = createWorld({ ...cfg, personas: ['person-virtanen', 'person-norrsken'] });
    const c = w0.companies.find((x) => x.status === 'listed' && x.currency === 'SEK')!;
    const virt = w0.players.find((p) => p.ai)!;
    const w: World = {
      ...w0, day: 63,
      companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)),
      // Motspelaren har själv handelsförbud, så försäljningen går inte igenom.
      players: w0.players.map((p) => (p.id === 'p' ? { ...p, karma: -50 } : p.id === virt.id ? { ...p, tradingBanUntil: 1000 } : p)),
      accounts: w0.accounts.map((a) => (a.id === virt.ai!.accountId ? { ...a, positions: [{ companyId: c.id, cls: c.shareClasses[0].cls, qty: 1000, avgCost: 1 }] } : a)),
    };
    const out = ethicalExits(w);
    expect(out.accounts.find((a) => a.id === virt.ai!.accountId)!.positions[0].qty).toBe(1000);
    expect(out.news.filter((n) => n.person === virt.id)).toHaveLength(0);
    // Utan förbud säljer den och skriver om det, och affären hamnar i tidningens logg om den är stor.
    const free = ethicalExits({ ...w, players: w.players.map((p) => (p.id === virt.id ? { ...p, tradingBanUntil: -1 } : p)) });
    expect(free.news.filter((n) => n.person === virt.id)).toHaveLength(1);
  });

  it('maktlistan böjer bolag rätt och valideraren ändrar inte filen den får', () => {
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.status === 'listed')!;
    const w: World = { ...w0, day: 40, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)) };
    expect(powerList(w).news.at(-1)!.body).toMatch(/kontrollerar 1 bolag/);
    const mod = { ...JSON.parse(JSON.stringify(example)), personas: [{ name: 'A', country: 'SE', style: 'raider', color: '#112233', risk: 0.5, ethics: 0, sectors: [], trait: 'x', quote: 'y' }] };
    delete mod.companies;
    const copy = JSON.stringify(mod);
    validateMod(mod);
    expect(JSON.stringify(mod)).toBe(copy);
  });

  it('holdingbolaget beskattas för fondlikvidation och obligationer i en konkurs', () => {
    const { w: w0, h } = holding();
    // Obligationer i ett bolag som likvideras.
    const b = w0.bonds.find((x) => w0.companies.find((c) => c.id === x.issuer)?.status === 'listed')!;
    let w: World = { ...w0, accounts: w0.accounts.map((a) => (a.id === h ? { ...a, derivs: [...(a.derivs ?? []), { key: `BND:${b.id}`, kind: 'bond', qty: 10, avgCost: 500 }] } : a)) } as World;
    const t0 = acc(w, h).taxableYTD;
    const r = liquidate(w, b.issuer);
    if (r.error) throw new Error(r.error);
    const gain = acc(r.world, h).realizedGainsYTD - acc(w, h).realizedGainsYTD;
    expect(acc(r.world, h).taxableYTD - t0).toBeCloseTo(gain, 2);
    // Andelar i en hävstångsfond som stängs när värdet rasat.
    const f = w0.funds.find((x) => x.kind === 'bull3')!;
    w = { ...w0, day: 3, funds: w0.funds.map((x) => (x.id === f.id ? { ...x, navSEK: 0.5, startNavSEK: 100 } : x)), accounts: w0.accounts.map((a) => (a.id === h ? { ...a, taxableYTD: 0, derivs: [{ key: `FND:${f.id}`, kind: 'fund', qty: 100, avgCost: 0.1 }] } : a)) } as World;
    const after = stepFunds(w, w.macro);
    const g2 = acc(after, h).realizedGainsYTD - acc(w, h).realizedGainsYTD;
    expect(g2).not.toBe(0);
    expect(acc(after, h).taxableYTD).toBeCloseTo(g2, 4);
  });
});
