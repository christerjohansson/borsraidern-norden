import { describe, it, expect, afterEach } from 'vitest';
import { Room, ROOM_CODE_ALPHABET } from '../../src/server/room';
import type { GameConfig } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'spel', goal: 'rikast10ar', seed: 3, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Lärare' };
let rooms: Room[] = [];
afterEach(() => { for (const r of rooms) r.stop(); rooms = []; });
const make = (opts: ConstructorParameters<typeof Room>[0] = {}) => { const r = new Room(opts); rooms.push(r); return r; };
const joined = (r: Room, name: string) => { const j = r.join(r.code, name); if ('error' in j) throw new Error(j.error); return j; };

describe('spelrum', () => {
  it('rumskoden har sex tecken utan förväxlingsbara tecken och nycklarna är 128 bitar', () => {
    const r = make();
    expect(r.code).toMatch(new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`));
    expect(ROOM_CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(r.hostKey).toMatch(/^[0-9a-f]{32}$/);
    const a = joined(r, 'Anna');
    expect(a.key).toMatch(/^[0-9a-f]{32}$/);
    expect(a.key).not.toBe(r.hostKey);
    expect('error' in r.join('ZZZZZZ', 'Bo')).toBe(true);
    expect('error' in r.join(r.code.toLowerCase(), 'Bo')).toBe(false);
  });

  it('utan nyckel 401, med okänd nyckel 401', () => {
    const r = make();
    expect(r.handle(undefined, { t: 'speed', daysPerMinute: 5 }).status).toBe(401);
    expect(r.handle('0'.repeat(32), { t: 'speed', daysPerMinute: 5 }).status).toBe(401);
  });

  it('värden startar spelet med alla anslutna, och en elev som ansluter senare får egna konton', () => {
    const r = make();
    const a = joined(r, 'Anna');
    expect(r.handle(r.hostKey, { t: 'new', cfg }).status).toBe(202);
    const w = r.world!;
    expect(w.config.mode).toBe('sandlåda');
    expect(w.players.filter((p) => p.isHuman).map((p) => p.name)).toEqual(['Anna']);
    expect(w.accounts.some((x) => x.id === `${a.playerId}-af`)).toBe(true);
    const b = joined(r, 'Bo');
    expect(r.world!.accounts.find((x) => x.id === `${b.playerId}-af`)!.cashSEK).toBe(cfg.startCapitalSEK);
    expect(r.viewFor(b.key)!.me).toBe(b.playerId);
    expect(r.viewFor(b.key)!.isHost).toBe(false);
  });

  it('annan spelares konto nekas och aktören kan inte väljas av klienten', () => {
    const r = make();
    const a = joined(r, 'Anna'), b = joined(r, 'Bo');
    r.handle(r.hostKey, { t: 'new', cfg });
    const c = r.world!.companies.find((x) => x.status === 'listed' && x.list === 'Large')!;
    const cls = c.shareClasses.find((x) => x.listed)!.cls;
    const before = r.world!.accounts.find((x) => x.id === `${a.playerId}-af`)!.cashSEK;
    const res = r.handle(b.key, { t: 'action', a: { type: 'order', accountId: `${a.playerId}-af`, companyId: c.id, cls, qty: 10 } });
    expect(res.error).toMatch(/annan spelare/);
    // Ett medskickat actor-fält skrivs över med nyckelns spelare.
    const res2 = r.handle(b.key, { t: 'action', a: { type: 'order', accountId: `${a.playerId}-af`, companyId: c.id, cls, qty: 10, actor: a.playerId } });
    expect(res2.error).toMatch(/annan spelare/);
    expect(r.world!.accounts.find((x) => x.id === `${a.playerId}-af`)!.cashSEK).toBe(before);
    expect(r.handle(b.key, { t: 'action', a: { type: 'order', accountId: `${b.playerId}-af`, companyId: c.id, cls, qty: 10 } }).error).toBeUndefined();
    expect(r.world!.accounts.find((x) => x.id === `${b.playerId}-af`)!.positions).toHaveLength(1);
  });

  it('bara värden ändrar hastighet, startar, laddar och hoppar i tiden', () => {
    const r = make();
    const a = joined(r, 'Anna');
    for (const msg of [{ t: 'new', cfg }, { t: 'speed', daysPerMinute: 5 }, { t: 'skipQuarter' }, { t: 'tick', days: 1 }, { t: 'load', world: {} }, { t: 'getWorld' }, { t: 'subtick', dt: 250 }, { t: 'verify', file: {}, index: 0 }])
      expect(r.handle(a.key, msg).status).toBe(403);
    r.handle(r.hostKey, { t: 'new', cfg });
    expect(r.handle(r.hostKey, { t: 'speed', daysPerMinute: 5 }).status).toBe(202);
    expect(r.speed).toBe(5);
    expect(r.handle(r.hostKey, { t: 'speed', daysPerMinute: 0 }).status).toBe(202);
  });

  it('21 meddelanden på en sekund ger 429 och för stora meddelanden 413', () => {
    let t = 1000;
    const r = make({ now: () => t });
    const a = joined(r, 'Anna');
    r.handle(r.hostKey, { t: 'new', cfg });
    for (let i = 0; i < 20; i++) expect(r.handle(a.key, { t: 'company', id: 'x' }).status).toBe(202);
    expect(r.handle(a.key, { t: 'company', id: 'x' }).status).toBe(429);
    t += 1001;
    expect(r.handle(a.key, { t: 'company', id: 'x' }).status).toBe(202);
    expect(r.handle(a.key, { t: 'company', id: 'x' }, 64 * 1024 + 1).status).toBe(413);
  });

  it('40 spelare, den 41:a nekas', () => {
    const r = make();
    for (let i = 0; i < 40; i++) joined(r, `Elev ${i + 1}`);
    const x = r.join(r.code, 'Elev 41');
    expect('error' in x && x.status).toBe(409);
  });

  it('en borttagen spelare kan inte skicka eller ta emot', () => {
    const r = make();
    const a = joined(r, 'Anna');
    let closed = false;
    const got: string[] = [];
    const off = r.subscribe(a.key, (o) => got.push(o.t), () => { closed = true; });
    expect(off).not.toBeNull();
    r.kick(a.playerId);
    expect(closed).toBe(true);
    // Eleven får veta att läraren tagit bort hen innan anslutningen stängs.
    expect(got.at(-1)).toBe('kicked');
    expect(r.handle(a.key, { t: 'company', id: 'x' }).status).toBe(401);
    expect(r.subscribe(a.key, () => {}, () => {})).toBeNull();
  });
});

describe('spelrum och lägen för en spelare (0.14)', () => {
  it('sparläge och kampanj följer inte med in i ett spelrum', () => {
    const r = make();
    joined(r, 'Ada');
    expect(r.handle(r.hostKey, { t: 'new', cfg: { ...cfg, saver: { monthlySEK: 1000 }, campaign: { chapter: 'itbubblan' } } }).status).toBe(202);
    expect(r.world!.config.saver).toBeUndefined();
    expect(r.world!.config.campaign).toBeUndefined();
  });
  it('ett sparat spel i sparläge eller kampanj blir ett vanligt spelrum när det laddas', async () => {
    const { createWorld } = await import('../../src/engine/world');
    const r = make();
    joined(r, 'Ada');
    const saved = createWorld({ ...cfg, mode: 'sandlåda', goal: undefined, startCapitalSEK: 10_000, saver: { monthlySEK: 1000 }, campaign: { chapter: 'itbubblan' } });
    expect(r.handle(r.hostKey, { t: 'load', world: saved }).status).toBe(202);
    expect(r.world!.config.saver).toBeUndefined();
    expect(r.world!.config.campaign).toBeUndefined();
  });
});
