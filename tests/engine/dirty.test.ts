import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, applyAction, HUMAN_ID } from '../../src/engine/world';
import { isWeak, stepDirty, LAWSUIT_COST } from '../../src/engine/dirty';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 23, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const me = (w: World) => w.players.find((p) => p.id === HUMAN_ID)!;
const af = (w: World) => w.accounts.find((a) => a.id === 'p-af')!;
const get = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const target = (w: World) => w.companies.find((c) => c.status === 'listed' && c.list === 'Large' && c.currency === 'SEK' && !c.bank && !c.property)!;
const put = (w: World, c: CompanyState): World => ({ ...w, companies: w.companies.map((x) => (x.id === c.id ? c : x)) });
const short = (w: World, c: CompanyState): World => ({ ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [{ companyId: c.id, cls: c.shareClasses.find((s) => s.listed)!.cls, qty: -1000, avgCost: c.price }] } : a)) });

describe('smutsiga knep', () => {
  it('ett rykte ger kursdrift och höjer tillsynsmätaren 15', () => {
    const w = createWorld(cfg);
    const c = target(w);
    const r = applyAction(w, { type: 'dirty', kind: 'rykte', companyId: c.id, dir: 1 });
    expect(r.error).toBeUndefined();
    expect(get(r.world, c.id).newsDrift).toBeCloseTo(c.newsDrift + 0.06, 10);
    expect(me(r.world).heat).toBeCloseTo(15, 6);
    expect(applyAction(r.world, { type: 'dirty', kind: 'rykte', companyId: c.id, dir: -1 }).error).toMatch(/nyligen/);
  });

  it('handel inom tio dagar efter ett rykte ger 30 till för marknadsmanipulation', () => {
    const w = createWorld(cfg);
    const c = target(w);
    const r = applyAction(w, { type: 'dirty', kind: 'rykte', companyId: c.id, dir: 1 }).world;
    const t = applyAction({ ...r, day: r.day + 5 }, { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((s) => s.listed)!.cls, qty: 100 });
    expect(t.error).toBeUndefined();
    expect(me(t.world).heat).toBeGreaterThanOrEqual(15 + 30 - 1);
    expect(L(t.world).concepts.pending).toContain('marknadsmanipulation');
    // Bara en gång per rykte.
    const t2 = applyAction(t.world, { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((s) => s.listed)!.cls, qty: 100 });
    expect(me(t2.world).heat).toBeCloseTo(me(t.world).heat!, 6);
  });

  it('en stämning kostar 2 MSEK och avgörs efter 126 dagar', () => {
    const w = createWorld(cfg);
    const c = target(w);
    const r = applyAction(w, { type: 'dirty', kind: 'stamning', companyId: c.id });
    expect(r.error).toBeUndefined();
    expect(af(r.world).cashSEK).toBeCloseTo(af(w).cashSEK - LAWSUIT_COST, 4);
    expect(get(r.world, c.id).price).toBeCloseTo(c.price * 0.97, 6);
    const ls = L(r.world).lawsuits[0];
    expect(ls.rulingDay).toBe(w.day + 126);
    expect(L(stepDirty({ ...r.world, day: ls.rulingDay - 1 })).lawsuits).toHaveLength(1);
    const done = stepDirty({ ...r.world, day: ls.rulingDay });
    expect(L(done).lawsuits).toHaveLength(0);
    const cash = af(done).cashSEK - af(r.world).cashSEK;
    expect([-5e6, 3e6]).toContain(Math.round(cash));
    if (cash < 0) expect(me(done).karma).toBe(-15);
  });

  it('en sann blankningsrapport mot ett svagt bolag fäller kursen utan tillsyn', () => {
    const w0 = createWorld(cfg);
    const c = { ...target(w0), ttmNetIncome: -1e9 };
    expect(isWeak(c, w0.macro)).toBe(true);
    const w = short(put(w0, c), c);
    const r = applyAction(w, { type: 'dirty', kind: 'blankningsrapport', companyId: c.id });
    expect(r.error).toBeUndefined();
    expect(get(r.world, c.id).price).toBeCloseTo(c.price * 0.8, 6);
    expect(me(r.world).heat).toBe(0);
    const later = stepDirty({ ...r.world, day: r.world.day + 21 });
    expect(me(later).heat).toBe(0);
  });

  it('en vilseledande rapport mot ett starkt bolag går tillbaka och ger tillsyn och sämre karma', () => {
    const w0 = createWorld(cfg);
    const c = target(w0);
    expect(isWeak(c, w0.macro)).toBe(false);
    const w = short(w0, c);
    const r = applyAction(w, { type: 'dirty', kind: 'blankningsrapport', companyId: c.id });
    expect(get(r.world, c.id).price).toBeCloseTo(c.price * 0.92, 6);
    const later = stepDirty({ ...r.world, day: r.world.day + 21 });
    expect(get(later, c.id).price).toBeCloseTo(c.price, 6);
    expect(me(later).heat).toBeCloseTo(35, 6);
    expect(me(later).karma).toBe(-10);
    expect(later.news.some((n) => /tillbakavisar/.test(n.title))).toBe(true);
  });

  it('blankningsrapport kräver blankning', () => {
    const w = createWorld(cfg);
    expect(applyAction(w, { type: 'dirty', kind: 'blankningsrapport', companyId: target(w).id }).error).toMatch(/blankar aktien/);
  });

  it('nekas mot eget bolag och under handelsförbud', () => {
    const w = createWorld(cfg);
    const c = target(w);
    const mine = put(w, { ...c, controllerId: HUMAN_ID });
    expect(applyAction(mine, { type: 'dirty', kind: 'rykte', companyId: c.id, dir: -1 }).error).toMatch(/själv kontrollerar/);
    const banned = { ...w, players: w.players.map((p) => (p.id === HUMAN_ID ? { ...p, tradingBanUntil: w.day + 10 } : p)) };
    expect(applyAction(banned, { type: 'dirty', kind: 'stamning', companyId: c.id }).error).toMatch(/handelsförbud/);
  });
});
