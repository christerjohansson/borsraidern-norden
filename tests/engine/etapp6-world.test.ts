import { describe, it, expect } from 'vitest';
import { L, setL } from '../helpers/learning';
import { createWorld, applyAction, HUMAN_ID } from '../../src/engine/world';
import { migrateWorld } from '../../src/save/migrate';
import { holdingsFromAccounts } from '../../src/engine/ownership';
import { yearEndTax, newAccount } from '../../src/engine/accounts';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 7, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' };

describe('world v5', () => {
  it('createWorld ger version 5, KF-konto och tomma listor', () => {
    const w = createWorld(cfg);
    expect(w.version).toBe(7);
    const kf = w.accounts.find((a) => a.id === 'p-kf');
    expect(kf?.type).toBe('KF');
    expect(kf?.cashSEK).toBe(0);
    expect(w.chains).toEqual([]);
    for (const k of ['tips', 'trades', 'history', 'reflections', 'achievements', 'challenges', 'watchlist', 'alerts'] as const) expect(L(w)[k]).toEqual([]);
    expect(L(w).concepts).toEqual({ seen: [], pending: [] });
    expect(w.players[0].heat).toBe(0);
  });

  it('migrerar en v4-värld till v5', () => {
    const w = createWorld(cfg);
    const v4 = { ...w, version: 4, players: w.players.map(({ learning: _l, ...p }) => p) } as World;
    delete (v4 as Partial<World>).chains;
    v4.accounts = v4.accounts.filter((a) => a.type !== 'KF');
    v4.players = v4.players.map(({ heat: _h, ...p }) => p);
    const m = migrateWorld(v4);
    expect(m.version).toBe(7);
    expect(m.accounts.some((a) => a.id === 'p-kf' && a.type === 'KF')).toBe(true);
    expect(m.chains).toEqual([]);
    expect(L(m).concepts).toEqual({ seen: [], pending: [] });
    expect(m.players[0].heat).toBe(0);
  });

  it('KF tillåter varken blankning eller belåning', () => {
    const w = createWorld(cfg);
    const c = w.companies.find((x) => x.list === 'Large')!;
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    const short = applyAction(w, { type: 'order', accountId: 'p-kf', companyId: c.id, cls, qty: -100 });
    expect(short.error).toMatch(/Blankning/);
    const loan = applyAction(w, { type: 'borrow', accountId: 'p-kf', amountSEK: 1000 });
    expect(loan.error).toBeTruthy();
  });

  it('KF-innehav ger inga röster åt spelaren', () => {
    const kf = { ...newAccount('p-kf', HUMAN_ID, 'KF', 0), positions: [{ companyId: 'x', cls: 'A', qty: 100, avgCost: 1 }] };
    const h = holdingsFromAccounts([kf]);
    expect(h[0].owner).toBe('kf-forsakring');
  });

  it('ISK och KF delar den skattefria nivån', () => {
    const isk = { ...newAccount('p-isk', HUMAN_ID, 'ISK', 0), iskCapitalSamples: [200_000] };
    const kf = { ...newAccount('p-kf', HUMAN_ID, 'KF', 0), iskCapitalSamples: [200_000] };
    const slr = 0.0255;
    // 400 000 totalt, 300 000 fritt → 100 000 beskattas, 50 000 per konto.
    const t = yearEndTax(isk, slr, 0.206, 150_000) + yearEndTax(kf, slr, 0.206, 150_000);
    expect(t).toBeCloseTo(100_000 * (slr + 0.01) * 0.3, 0);
  });
});
