import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay, partyVotes } from '../../src/engine/world';
import { tradeDeriv } from '../../src/engine/instruments/trading';
import { futureKey, futureExpiries } from '../../src/engine/instruments/futures';
import { newWorld } from '../../src/worker/protocol';
import { ALL_COMPANIES } from '../../src/data/companies';
import example from '../../docs/moddar/exempel-modd.json';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 21, startCapitalSEK: 2e10, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
function holding(cash: number): { w: World; h: string } {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Robot Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: cash }).world;
  return { w, h: w.accounts.find((a) => a.type === 'HOLDING')!.id };
}
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;

describe('rättningar efter granskningen av 0.13', () => {
  it('roboten köper aldrig så att partens röster når 5 %', () => {
    const { w: w0 } = holding(1.5e10);
    // Bara bolag med röststarka aktier som största noterade aktieslag finns kvar, och alla är billiga för värdejägaren.
    const strongA = (c: CompanyState) => { const l = c.shareClasses.filter((s) => s.listed); const big = [...l].sort((a, b) => b.shares - a.shares)[0]; return !!big && big.votesPerShare > Math.min(...c.shareClasses.map((s) => s.votesPerShare)); };
    const keep = new Set(w0.companies.filter((c) => c.status === 'listed' && strongA(c)).map((c) => c.id));
    expect(keep.size).toBeGreaterThan(0);
    // Färre aktier gör bolagen små, så att robotens 10 % av kapitalet räcker till över 5 % av kapitalet i bolaget.
    let w: World = { ...w0, companies: w0.companies.map((c) => (keep.has(c.id) ? { ...c, price: c.price * 0.3, dailyLiquidity: 1, shareClasses: c.shareClasses.map((s) => ({ ...s, shares: Math.floor(s.shares / 400) })) } : { ...c, status: 'delisted' as const })) };
    w = applyAction(w, { type: 'robot', op: 'buy', strategy: 'varde', cashShare: 1, stopLoss: 0.5 }).world;
    for (let d = 0; d < 30; d++) w = stepDay(w);
    const bought = w.robots![0].managed;
    expect(bought.length).toBeGreaterThan(0);
    for (const cid of bought) expect(partyVotes(w, 'p', w.companies.find((c) => c.id === cid)!), cid).toBeLessThan(0.05);
  });

  it('roboten säljer bara sina egna aktier och köper inte bolag som holdingbolaget redan äger', () => {
    const { w: w0, h } = holding(1e9);
    let w = applyAction(w0, { type: 'robot', op: 'buy', strategy: 'varde', cashShare: 0.5, stopLoss: 0.1 }).world;
    for (let d = 0; d < 6; d++) w = stepDay(w);
    const r = w.robots![0];
    const cid = r.managed[0];
    const c = w.companies.find((x) => x.id === cid)!;
    const cls = acc(w, h).positions.find((p) => p.companyId === cid)!.cls;
    const robotQty = acc(w, h).positions.find((p) => p.companyId === cid)!.qty;
    // Spelaren köper själv fler aktier i samma bolag i holdingbolaget.
    w = applyAction(w, { type: 'order', accountId: h, companyId: cid, cls, qty: 1000 }).world;
    const total = acc(w, h).positions.find((p) => p.companyId === cid && p.cls === cls)!.qty;
    expect(total).toBeGreaterThan(robotQty);
    const crash: World = { ...w, day: 9, companies: w.companies.map((x) => (x.id === cid ? { ...x, price: c.price * 0.4, dailyLiquidity: 1 } : x)) };
    const after = stepDay(crash);
    const sold = after.robots![0].log.filter((t) => t.key === cid && t.qty < 0).reduce((s, t) => s - t.qty, 0);
    expect(sold).toBeLessThanOrEqual(robotQty);
    expect(acc(after, h).positions.find((p) => p.companyId === cid && p.cls === cls)?.qty ?? 0).toBeGreaterThanOrEqual(total - robotQty);

    // Ett bolag som holdingbolaget redan äger köper roboten inte.
    const { w: w1, h: h1 } = holding(1e9);
    const cands = w1.companies.filter((x) => x.status === 'listed');
    let x1 = w1;
    for (const k of cands.slice(0, 40)) { const sc = k.shareClasses.find((s) => s.listed); if (sc) x1 = applyAction(x1, { type: 'order', accountId: h1, companyId: k.id, cls: sc.cls, qty: 10 }).world; }
    const ownedBefore = new Set(acc(x1, h1).positions.map((p) => p.companyId));
    x1 = applyAction(x1, { type: 'robot', op: 'buy', strategy: 'varde', cashShare: 0.5, stopLoss: 0.2 }).world;
    for (let d = 0; d < 11; d++) x1 = stepDay(x1);
    for (const k of x1.robots![0].managed) expect(ownedBefore.has(k), k).toBe(false);
  });

  it('holdingbolagets terminer kräver säkerhet i kassan, inte i aktier', () => {
    const { w: w0, h } = holding(1e9);
    let w = w0;
    const big = w.companies.filter((c) => c.status === 'listed' && c.currency === 'SEK').slice(0, 5);
    for (const c of big) { const sc = c.shareClasses.find((s) => s.listed)!; w = applyAction(w, { type: 'order', accountId: h, companyId: c.id, cls: sc.cls, qty: Math.floor(1.9e8 / c.price) }).world; }
    w = { ...w, accounts: w.accounts.map((a) => (a.id === h ? { ...a, cashSEK: 1000 } : a)) };
    expect(tradeDeriv(w, h, futureKey('IDX', futureExpiries(w.day)[0]), 50).error).toMatch(/kassan/);
  });

  it('en modd med bara motspelare startar med spelets vanliga bolag även om "bara moddens bolag" är ikryssat', () => {
    const mod = { ...JSON.parse(JSON.stringify(example)), companies: [], personas: [{ name: 'Doris Dyrbar', country: 'FI', style: 'raider', color: '#aa3344', risk: 0.7, ethics: -0.2, sectors: ['skog'], trait: 'Köper skogsbolag', quote: 'Träd växer långsamt.' }] };
    const r = newWorld({ ...cfg, aiCount: 1, mod: { name: '', hash: '', only: true } }, mod, ALL_COMPANIES);
    if ('error' in r) throw new Error(r.error);
    expect(r.world.companies.length).toBeGreaterThan(100);
  });
});
