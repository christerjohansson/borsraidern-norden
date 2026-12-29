import { describe, it, expect, afterEach } from 'vitest';
import { connect } from 'node:net';
import { request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Room } from '../../src/server/room';
import { startRoomServer, isLoopback } from '../../src/server/http';
import { createWorld, addHuman, applyAction } from '../../src/engine/world';
import { startChain } from '../../src/engine/chains';
import { endChain } from '../../src/engine/learning';
import { CHAIN_BY_ID } from '../../src/engine/chains';
import { learningOf } from '../../src/engine/humans';
import { companyDetail } from '../../src/worker/protocol';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { GameConfig } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 6, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'x', room: true };
let rooms: Room[] = [];
let close: (() => Promise<void>) | null = null;
afterEach(async () => { for (const r of rooms) r.stop(); rooms = []; await close?.(); close = null; });
const make = () => { const r = new Room(); rooms.push(r); return r; };
const dist = (() => { const d = mkdtempSync(join(tmpdir(), 'br-dist-')); mkdirSync(join(d, 'assets')); writeFileSync(join(d, 'index.html'), '<!doctype html>'); return d; })();

function raw(port: number, path: string, opts: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; body: string; headers: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: opts.method ?? 'GET', headers: { Host: `localhost:${port}`, ...opts.headers } }, (res) => {
      let body = ''; res.setEncoding('utf8'); res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
    });
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}
const json = { 'Content-Type': 'application/json' };

describe('rättningar efter säkerhetsgranskningen', () => {
  it('C1: en felformad förfrågan kraschar inte servern', async () => {
    const s = await startRoomServer({ port: 0, distDir: dist });
    close = s.close;
    const reply = await new Promise<string>((resolve) => {
      const sock = connect(s.port, '127.0.0.1', () => sock.write(`GET //[ HTTP/1.1\r\nHost: localhost:${s.port}\r\n\r\n`));
      let data = ''; sock.on('data', (d) => { data += d.toString(); sock.end(); }); sock.on('close', () => resolve(data)); sock.on('error', () => resolve(data));
    });
    expect(reply).toMatch(/^HTTP\/1\.1 400/);
    expect((await raw(s.port, '/anslut')).status).toBe(200);
  });

  it('I2: lärarnyckeln fungerar bara från den egna datorn', async () => {
    expect(isLoopback('127.0.0.1')).toBe(true);
    expect(isLoopback('::1')).toBe(true);
    expect(isLoopback('::ffff:127.0.0.1')).toBe(true);
    expect(isLoopback('192.168.1.20')).toBe(false);
    expect(isLoopback(undefined)).toBe(false);
    const s = await startRoomServer({ port: 0, distDir: dist, isLocalAddress: () => false });
    close = s.close;
    expect((await raw(s.port, '/msg', { method: 'POST', headers: { ...json, 'X-Nyckel': s.room.hostKey }, body: JSON.stringify({ t: 'speed', daysPerMinute: 5 }) })).status).toBe(403);
    expect((await raw(s.port, `/events?nyckel=${s.room.hostKey}`)).status).toBe(403);
  });

  it('I3: anslutningar begränsas per adress, rummet kan låsas och en borttagen elevs dator kan inte ansluta igen', () => {
    const r = make();
    for (let i = 0; i < 3; i++) expect('error' in r.join(r.code, `A${i}`, '192.168.1.50')).toBe(false);
    const fourth = r.join(r.code, 'A3', '192.168.1.50');
    expect('error' in fourth && fourth.status).toBe(429);
    // Den egna datorn (lärarens provspel) är undantagen.
    for (let i = 0; i < 5; i++) expect('error' in r.join(r.code, `L${i}`, '127.0.0.1')).toBe(false);
    const b = r.join(r.code, 'Bo', '192.168.1.51') as { playerId: string };
    r.kick(b.playerId);
    const again = r.join(r.code, 'Bo igen', '192.168.1.51');
    expect('error' in again && again.status).toBe(403);
    expect(r.handle(r.hostKey, { t: 'lock', locked: true }).status).toBe(202);
    expect(r.info().locked).toBe(true);
    const locked = r.join(r.code, 'Cia', '192.168.1.52');
    expect('error' in locked && locked.status).toBe(423);
    r.handle(r.hostKey, { t: 'lock', locked: false });
    expect('error' in r.join(r.code, 'Cia', '192.168.1.52')).toBe(false);
  });

  it('I3: fem anslutningsförsök per minut och adress', () => {
    let t = 0;
    const r = new Room({ now: () => t }); rooms.push(r);
    for (let i = 0; i < 5; i++) r.join('ZZZZZZ', 'x', '10.0.0.9');
    const sixth = r.join(r.code, 'x', '10.0.0.9');
    expect('error' in sixth && sixth.status).toBe(429);
    t += 61_000;
    expect('error' in r.join(r.code, 'x', '10.0.0.9')).toBe(false);
  });

  it('I4: högst två anslutningar per nyckel, den äldsta stängs', () => {
    const r = make();
    const a = r.join(r.code, 'Anna') as { key: string };
    const closed: number[] = [];
    for (let i = 0; i < 3; i++) r.subscribe(a.key, () => {}, () => closed.push(i));
    expect(closed).toEqual([0]);
  });

  it('M1: läraren kan inte låsa servern med ett enormt tidshopp eller en okänd hastighet', () => {
    const r = make();
    r.join(r.code, 'Anna');
    r.handle(r.hostKey, { t: 'new', cfg });
    const t0 = Date.now();
    expect(r.handle(r.hostKey, { t: 'tick', days: 1e9 }).status).toBe(202);
    expect(r.world!.day).toBeLessThanOrEqual(63);
    expect(Date.now() - t0).toBeLessThan(30_000);
    expect(r.handle(r.hostKey, { t: 'speed', daysPerMinute: 100000 }).status).toBe(400);
    expect(r.speed).toBe(0);
  });

  it('M6: spelet startar inte utan elever, och borttagna elever får inget konto', () => {
    const r = make();
    expect(r.handle(r.hostKey, { t: 'new', cfg }).status).toBe(409);
    const a = r.join(r.code, 'Anna') as { playerId: string };
    const b = r.join(r.code, 'Bo') as { playerId: string };
    r.kick(b.playerId);
    expect(r.handle(r.hostKey, { t: 'new', cfg }).status).toBe(202);
    expect(r.world!.players.filter((p) => p.isHuman).map((p) => p.id)).toEqual([a.playerId]);
  });

  it('M5: reflektionen efter en kris räknas från rätt startvärde i ett rum, även för den som anslöt senare', () => {
    let w = createWorld(cfg, ALL_COMPANIES, [{ id: 'e1', name: 'Anna', color: '#000' }]);
    const def = [...CHAIN_BY_ID.values()][0];
    w = startChain(w, def.id);
    const st = (w.chains ?? []).find((c) => c.id === def.id)!;
    expect(st.worthStartBy?.e1).toBe(1e8);
    w = addHuman(w, { id: 'e2', name: 'Bo', color: '#111' });
    expect((w.chains ?? []).find((c) => c.id === def.id)!.worthStartBy?.e2).toBe(1e8);
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'e2-af' ? { ...a, cashSEK: 1.1e8 } : a)) };
    w = endChain(w, (w.chains ?? []).find((c) => c.id === def.id)!, def);
    expect(learningOf(w, 'e2').reflections.at(-1)!.me).toBeCloseTo(0.1, 6);
  });

  it('M7: fond- och holdingnamn kortas och rensas', () => {
    let w = createWorld(cfg, ALL_COMPANIES, [{ id: 'e1', name: 'Anna', color: '#000' }]);
    w = applyAction(w, { type: 'startFund', name: '<b>' + 'x'.repeat(60000), seedSEK: 2e6, actor: 'e1' }).world;
    const f = w.funds.find((x) => x.managerId === 'e1')!;
    expect(f.name.length).toBeLessThanOrEqual(40);
    expect(f.name).not.toMatch(/[<>]/);
    w = applyAction(w, { type: 'foundHolding', name: 'y'.repeat(500), actor: 'e1' }).world;
    expect(w.accounts.find((a) => a.id === 'e1-holding')!.name!.length).toBeLessThanOrEqual(40);
  });

  it('M8: dolda reserver syns bara för den som kontrollerar bolaget', () => {
    let w = createWorld(cfg, ALL_COMPANIES, [{ id: 'e1', name: 'Anna', color: '#000' }, { id: 'e2', name: 'Bo', color: '#111' }]);
    const c = w.companies.find((x) => x.status === 'listed')!;
    w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'e1', hiddenReserves: 5e7, policy: { ...x.policy, hiddenPct: 0.02 } } : x)) };
    expect(companyDetail(w, c.id, 'e1')!.company.hiddenReserves).toBe(5e7);
    expect(companyDetail(w, c.id, 'e2')!.company.hiddenReserves).toBeUndefined();
    expect(companyDetail(w, c.id, 'e2')!.company.policy.hiddenPct ?? 0).toBe(0);
  });

  it('I5: händelseströmmen komprimeras och talen avrundas', async () => {
    const s = await startRoomServer({ port: 0, distDir: dist });
    close = s.close;
    const j = JSON.parse((await raw(s.port, '/join', { method: 'POST', headers: json, body: JSON.stringify({ code: s.room.code, name: 'Anna' }) })).body);
    s.room.handle(s.room.hostKey, { t: 'new', cfg });
    const ctrl = new AbortController();
    const res = await fetch(`http://localhost:${s.port}/events?nyckel=${j.key}`, { headers: { 'Accept-Encoding': 'gzip' }, signal: ctrl.signal });
    expect(res.headers.get('content-encoding')).toBe('gzip');
    const reader = res.body!.getReader();
    let buf = '';
    const dec = new TextDecoder();
    const complete = () => buf.split('\n\n').slice(0, -1).find((e) => e.includes('"snapshot"'));
    while (!complete()) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); }
    ctrl.abort();
    const line = complete()!.split('\n').find((l) => l.startsWith('data: '))!;
    // Inga flyttal med fler än tio värdesiffror.
    const sig = (n: string) => n.replace(/^-/, '').replace('.', '').replace(/e.*$/i, '').replace(/^0+/, '').length;
    const floats = line.match(/-?\d+\.\d+(e-?\d+)?/gi) ?? [];
    expect(floats.length).toBeGreaterThan(0);
    expect(Math.max(...floats.map(sig))).toBeLessThanOrEqual(10);
    expect(JSON.parse(line.slice(6)).view.me).toBe(j.playerId);
  });

  it('M4: för stora meddelanden avbryts med 413', async () => {
    const s = await startRoomServer({ port: 0, distDir: dist });
    close = s.close;
    const j = JSON.parse((await raw(s.port, '/join', { method: 'POST', headers: json, body: JSON.stringify({ code: s.room.code, name: 'Åsa Öberg' }) })).body);
    expect(s.room.players()[0].name).toBe('Åsa Öberg');
    const big = JSON.stringify({ t: 'company', id: 'å'.repeat(70 * 1024) });
    expect((await raw(s.port, '/msg', { method: 'POST', headers: { ...json, 'X-Nyckel': j.key }, body: big })).status).toBe(413);
  });
});
