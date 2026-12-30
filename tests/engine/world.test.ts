import { describe, it, expect } from 'vitest';
import { createWorld, stepDay, applyAction, netWorthSEK, controlledMarketCapShare, checkGoal, continueGame } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { holdingsFromAccounts, voteShare } from '../../src/engine/ownership';
import { RULES } from '../../src/data/rules';
import type { GameConfig, World } from '../../src/engine/types';

const cfg = (over: Partial<GameConfig> = {}): GameConfig => ({
  mode: 'spel', goal: 'rikast10ar', seed: 1, startCapitalSEK: 100_000_000, aiCount: 2, aiDifficulty: 'normal',
  eventFrequency: 1, antitrust: true, playerName: 'Testaren', ...over,
});
const small = ALL_COMPANIES.filter((_, i) => i % 10 === 0);
const run = (w: World, days: number) => { for (let i = 0; i < days; i++) w = stepDay(w); return w; };

describe('världen', () => {
  it('är deterministisk', () => {
    expect(JSON.stringify(createWorld(cfg(), small))).toBe(JSON.stringify(createWorld(cfg(), small)));
    expect(JSON.stringify(run(createWorld(cfg(), small), 30))).toBe(JSON.stringify(run(createWorld(cfg(), small), 30)));
  });
  it('spelaren får startkapital och rätt antal AI', () => {
    const w = createWorld(cfg({ aiCount: 3 }), small);
    expect(w.players.filter((p) => !p.isHuman)).toHaveLength(3);
    expect(netWorthSEK(w, 'p')).toBeCloseTo(100_000_000, 0);
  });
  it('köp via applyAction uppdaterar konto och flöde, fel ger svenskt meddelande', () => {
    let w = createWorld(cfg(), small);
    const c = w.companies[0];
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    const r = applyAction(w, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 100 });
    expect(r.error).toBeUndefined();
    w = r.world;
    expect(w.accounts.find((a) => a.id === 'p-af')!.positions[0].qty).toBe(100);
    const bad = applyAction(w, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: 10 ** 12 });
    expect(bad.error).toBeTruthy();
  });
  it('spelläge rikast10ar avgörs exakt dag 2520 och kan fortsätta', () => {
    let w = createWorld(cfg({ aiCount: 1 }), small.slice(0, 15));
    w = run(w, 2519);
    expect(w.status).toBe('pågår');
    w = stepDay(w);
    expect(['mål_uppnått', 'förlorat']).toContain(w.status);
    const day = w.day;
    w = continueGame(w);
    expect(w.status).toBe('pågår');
    expect(w.continuedAfterGoal).toBe(true);
    w = run(w, 10);
    expect(w.day).toBe(day + 10);
    expect(w.status).toBe('pågår');
  });
  it('kontroll50: kontroll över halva börsvärdet vinner', () => {
    let w = createWorld(cfg({ goal: 'kontroll50' }), small);
    const sorted = [...w.companies].sort((a, b) => b.marketCap - a.marketCap);
    let acc = 0; const tot = w.companies.reduce((s, c) => s + c.marketCap, 0);
    const mine = new Set<string>();
    for (const c of sorted) { if (acc / tot >= 0.55) break; acc += c.marketCap; mine.add(c.id); }
    w = { ...w, companies: w.companies.map((c) => (mine.has(c.id) ? { ...c, controllerId: 'p' } : c)) };
    expect(controlledMarketCapShare(w, 'p')).toBeGreaterThan(0.5);
    expect(checkGoal(w).status).toBe('mål_uppnått');
  });
  it('sandlåda: 100 år utan NaN och med begränsad historik', () => {
    let w = createWorld(cfg({ mode: 'sandlåda', goal: undefined, aiCount: 2 }), ALL_COMPANIES.slice(0, 25));
    w = run(w, 25200);
    expect(w.status).toBe('pågår');
    for (const c of w.companies) { expect(Number.isFinite(c.price)).toBe(true); expect(c.history.length).toBeLessThanOrEqual(2520); }
    for (const p of w.players) expect(Number.isFinite(netWorthSEK(w, p.id))).toBe(true);
    expect(w.news.length).toBeLessThanOrEqual(500);
    expect(w.indexHistory.length).toBeLessThanOrEqual(2520);
  }, 150_000); // 25 200 börsdagar: eget tak eftersom simuleringen vuxit med instrument och kapitalmarknad
  it('AI bryter aldrig mot budplikt utan att lägga bud (2 år)', () => {
    let w = createWorld(cfg({ mode: 'sandlåda', aiCount: 4, aiDifficulty: 'svår' }), small);
    for (let d = 0; d < 504; d++) {
      w = stepDay(w);
      const h = holdingsFromAccounts(w.accounts);
      for (const p of w.players.filter((x) => !x.isHuman)) for (const c of w.companies.filter((x) => x.status === 'listed')) {
        const v = voteShare(h, p.id, c, {});
        const t = RULES[c.country].mandatoryBidThresholds[0];
        if (v >= t) expect(w.offers.some((o) => o.bidder === p.id && o.companyId === c.id) || w.pendingMandatory.some((m) => m.owner === p.id && m.companyId === c.id)).toBe(true);
      }
    }
  }, 300_000);

  it('prestanda: ett år med alla bolag och 4 AI under 10 sekunder', () => {
    let w = createWorld(cfg({ aiCount: 4 }));
    const t0 = performance.now();
    w = run(w, 252);
    expect(performance.now() - t0).toBeLessThan(10000);
    expect(w.day).toBe(252);
  });
});
