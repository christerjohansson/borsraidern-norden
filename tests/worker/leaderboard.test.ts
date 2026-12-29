import { describe, it, expect, afterEach } from 'vitest';
import { createWorld, applyAction } from '../../src/engine/world';
import { leaderboard } from '../../src/worker/protocol';
import { Room } from '../../src/server/room';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { GameConfig } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 9, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'x', room: true };
const H = [{ id: 'e1', name: 'Anna', color: '#f6ad55' }, { id: 'e2', name: 'Bo', color: '#63b3ed' }, { id: 'e3', name: 'Cia', color: '#68d391' }];
let rooms: Room[] = [];
afterEach(() => { for (const r of rooms) r.stop(); rooms = []; });

describe('lärarens topplista', () => {
  it('topplistan sorteras på förmögenhet och visar bara människor', () => {
    let w = createWorld(cfg, ALL_COMPANIES, H);
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'e2-af' ? { ...a, cashSEK: a.cashSEK * 2 } : a.id === 'e3-af' ? { ...a, cashSEK: a.cashSEK / 2 } : a)) };
    const c = w.companies.find((x) => x.status === 'listed' && x.list === 'Large')!;
    w = applyAction(w, { type: 'order', accountId: 'e1-af', companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 10, actor: 'e1' }).world;
    w = { ...w, players: w.players.map((p) => (p.id === 'e3' ? { ...p, karma: -20, heatStage: 1 as const } : p)) };
    const rows = leaderboard(w, { e1: true, e2: false, e3: true });
    expect(rows.map((r) => r.name)).toEqual(['Bo', 'Anna', 'Cia']);
    expect(rows[0]).toMatchObject({ id: 'e2', online: false, trades: 0 });
    expect(rows[1]).toMatchObject({ id: 'e1', online: true, trades: 1 });
    expect(rows[2]).toMatchObject({ karma: -20, heatStage: 1 });
    expect(rows[0].wealthSEK).toBeGreaterThan(rows[1].wealthSEK);
    expect(typeof rows[0].vsIndex).toBe('number');
  });

  it('ta bort spelare stänger dess anslutning och läraren ser topplistan', () => {
    const r = new Room(); rooms.push(r);
    const a = r.join(r.code, 'Anna') as { playerId: string; key: string };
    r.join(r.code, 'Bo');
    r.handle(r.hostKey, { t: 'new', cfg });
    let closed = false;
    r.subscribe(a.key, () => {}, () => { closed = true; });
    const info = r.info();
    expect(info.leaderboard!.map((x) => x.name).sort()).toEqual(['Anna', 'Bo']);
    expect(r.handle(a.key, { t: 'kick', playerId: a.playerId }).status).toBe(403);
    expect(r.handle(r.hostKey, { t: 'kick', playerId: a.playerId }).status).toBe(202);
    expect(closed).toBe(true);
    expect(r.handle(a.key, { t: 'company', id: 'x' }).status).toBe(401);
    expect(r.info().players.map((p) => p.name)).toEqual(['Bo']);
  });
});
