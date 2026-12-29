import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ACHIEVEMENTS, CHALLENGES, checkAchievements, stepChallenges } from '../../src/engine/learning';
import { checkAlerts } from '../../src/engine/watch';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 13, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const pol = (w: World) => w.companies.find((c) => c.id === 'fx-pol')!;
const setPol = (w: World, price: number): World => ({ ...w, companies: w.companies.map((c) => (c.id === 'fx-pol' ? { ...c, price } : c)) });

describe('prestationer', () => {
  it('har tolv prestationer och låser upp första affären med en nyhet', () => {
    expect(ACHIEVEMENTS).toHaveLength(12);
    const w0 = createWorld(cfg);
    const c = w0.companies.find((x) => x.list === 'Large' && !x.fictional)!;
    let w = applyAction(w0, { type: 'order', accountId: 'p-af', companyId: c.id, cls: c.shareClasses.find((s) => s.listed)!.cls, qty: 10 }).world;
    w = checkAchievements(w);
    expect(L(w).achievements).toContain('forsta-affaren');
    expect(w.news.at(-1)?.title).toMatch(/Prestation: Första affären/);
    expect(L(checkAchievements(w)).achievements.filter((a) => a === 'forsta-affaren')).toHaveLength(1);
  });
  it('stepDay kör kontrollen', () => {
    let w = createWorld(cfg);
    w = { ...w, accounts: [...w.accounts, { ...w.accounts[0], id: 'p-holding', type: 'HOLDING' as const }] };
    w = stepDay(w);
    expect(L(w).achievements).toContain('holding');
  });
});

describe('utmaningar', () => {
  it('har tre utmaningar', () => expect(CHALLENGES).toHaveLength(3));
  it('pressa blankaren lyckas vid +40 % inom tiden', () => {
    let w = applyAction(createWorld(cfg), { type: 'startChallenge', id: 'blankaren' }).world;
    expect(L(w).challenges[0].status).toBe('pågår');
    const ref = L(w).challenges[0].ref!;
    w = stepChallenges(setPol({ ...w, day: w.day + 10 }, ref * 1.45));
    expect(L(w).challenges[0].status).toBe('klar');
    expect(pol(w).price).toBeCloseTo(ref * 1.45 * 1.1, 6);
    expect(w.news.some((n) => /Blankaren ger upp/.test(n.title))).toBe(true);
  });
  it('pressa blankaren misslyckas när tiden tar slut', () => {
    let w = applyAction(createWorld(cfg), { type: 'startChallenge', id: 'blankaren' }).world;
    w = stepChallenges({ ...w, day: w.day + 63 });
    expect(L(w).challenges[0].status).toBe('misslyckad');
  });
  it('kan inte starta samma utmaning två gånger samtidigt', () => {
    const w = applyAction(createWorld(cfg), { type: 'startChallenge', id: 'first-north' }).world;
    expect(applyAction(w, { type: 'startChallenge', id: 'first-north' }).error).toMatch(/pågår/);
  });
});

describe('bevakning och kurslarm', () => {
  it('bevakning växlar', () => {
    let w = applyAction(createWorld(cfg), { type: 'watch', companyId: 'fx-pol', on: true }).world;
    expect(L(w).watchlist).toEqual(['fx-pol']);
    w = applyAction(w, { type: 'watch', companyId: 'fx-pol', on: false }).world;
    expect(L(w).watchlist).toEqual([]);
  });
  it('larm utlöses en gång och tas bort', () => {
    const w0 = createWorld(cfg);
    let w = applyAction(w0, { type: 'alert', companyId: 'fx-pol', kind: 'över', price: pol(w0).price * 1.2 }).world;
    expect(L(w).alerts).toHaveLength(1);
    w = checkAlerts(w);
    expect(L(w).alerts).toHaveLength(1);
    w = checkAlerts(setPol(w, pol(w0).price * 1.3));
    expect(L(w).alerts).toHaveLength(0);
    expect(w.news.at(-1)?.title).toMatch(/Kurslarm: Polstjärnan Gruv över/);
    expect(applyAction(w, { type: 'alert', companyId: 'fx-pol', kind: 'under', price: -1 }).error).toBeTruthy();
    const id = applyAction(w, { type: 'alert', companyId: 'fx-pol', kind: 'under', price: 1 }).world;
    expect(L(applyAction(id, { type: 'removeAlert', id: L(id).alerts[0].id }).world).alerts).toEqual([]);
  });
});
