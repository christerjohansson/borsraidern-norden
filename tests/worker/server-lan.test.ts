import { describe, it, expect, afterEach, beforeAll } from 'vitest';
import { request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startRoomServer, allowedHosts } from '../../src/server/http';

let close: (() => Promise<void>) | null = null;
afterEach(async () => { await close?.(); close = null; });

let dist = '';
beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), 'br-dist-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Börsraidern</title>');
  writeFileSync(join(dist, 'assets', 'app.js'), 'console.log(1)');
  writeFileSync(join(dist, '..', 'hemlig.txt'), 'hemligt');
});

/** Rå HTTP-förfrågan där Host och sökväg skickas exakt som de anges. */
function raw(port: number, path: string, opts: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: opts.method ?? 'GET', headers: { Host: `localhost:${port}`, ...opts.headers } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), body }));
    });
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}
const json = { 'Content-Type': 'application/json' };

describe('spelrum över HTTP', () => {
  it('utan nyckel 401 och med fel rumskod 403', async () => {
    const s = await startRoomServer({ port: 0, distDir: dist });
    close = s.close;
    expect((await raw(s.port, '/msg', { method: 'POST', headers: json, body: JSON.stringify({ t: 'company', id: 'x' }) })).status).toBe(401);
    expect((await raw(s.port, '/events')).status).toBe(401);
    expect((await raw(s.port, '/join', { method: 'POST', headers: json, body: JSON.stringify({ code: 'ZZZZZZ', name: 'Anna' }) })).status).toBe(403);
  });

  it('en elev ansluter och får en nyckel; annan spelares konto nekas', async () => {
    const s = await startRoomServer({ port: 0, distDir: dist });
    close = s.close;
    const j = await raw(s.port, '/join', { method: 'POST', headers: json, body: JSON.stringify({ code: s.room.code, name: 'Anna' }) });
    expect(j.status).toBe(200);
    const { playerId, key } = JSON.parse(j.body);
    const k2 = JSON.parse((await raw(s.port, '/join', { method: 'POST', headers: json, body: JSON.stringify({ code: s.room.code, name: 'Bo' }) })).body).key;
    expect((await raw(s.port, '/msg', { method: 'POST', headers: { ...json, 'X-Nyckel': s.room.hostKey }, body: JSON.stringify({ t: 'new', cfg: { mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'x' } }) })).status).toBe(202);
    const c = s.room.world!.companies.find((x) => x.status === 'listed')!;
    const order = { t: 'action', a: { type: 'order', accountId: `${playerId}-af`, companyId: c.id, cls: c.shareClasses.find((x) => x.listed)!.cls, qty: 5 } };
    const bad = await raw(s.port, '/msg', { method: 'POST', headers: { ...json, 'X-Nyckel': k2 }, body: JSON.stringify(order) });
    expect(bad.status).toBe(422);
    expect(bad.body).toMatch(/annan spelare/);
    expect((await raw(s.port, '/msg', { method: 'POST', headers: { ...json, 'X-Nyckel': key }, body: JSON.stringify(order) })).status).toBe(202);
    // Bara värden styr tiden.
    expect((await raw(s.port, '/msg', { method: 'POST', headers: { ...json, 'X-Nyckel': key }, body: JSON.stringify({ t: 'speed', daysPerMinute: 5 }) })).status).toBe(403);
  });

  it('främmande Host 403 och främmande Origin 403', async () => {
    const s = await startRoomServer({ port: 0, distDir: dist });
    close = s.close;
    expect((await raw(s.port, '/anslut', { headers: { Host: 'evil.example' } })).status).toBe(403);
    expect((await raw(s.port, '/anslut', { headers: { Host: `evil.example:${s.port}` } })).status).toBe(403);
    const r = await raw(s.port, '/join', { method: 'POST', headers: { ...json, Origin: 'http://evil.example' }, body: JSON.stringify({ code: s.room.code, name: 'Anna' }) });
    expect(r.status).toBe(403);
    expect((await raw(s.port, '/join', { method: 'POST', headers: { ...json, Origin: `http://localhost:${s.port}` }, body: JSON.stringify({ code: s.room.code, name: 'Anna' }) })).status).toBe(200);
  });

  it('nätläget tillåter datorns egna adresser och inga andra', () => {
    const hosts = allowedHosts(true);
    expect(hosts.has('localhost')).toBe(true);
    expect(hosts.has('127.0.0.1')).toBe(true);
    expect(hosts.has('evil.example')).toBe(false);
    expect(allowedHosts(false).size).toBeLessThanOrEqual(3);
  });

  it('statiska filer levereras och sökvägar med .. nekas', async () => {
    const s = await startRoomServer({ port: 0, distDir: dist });
    close = s.close;
    expect((await raw(s.port, '/')).status).toBe(302);
    const index = await raw(s.port, '/anslut');
    expect(index.status).toBe(200);
    expect(index.type).toMatch(/text\/html/);
    const js = await raw(s.port, '/assets/app.js');
    expect(js.status).toBe(200);
    expect(js.type).toMatch(/javascript/);
    for (const p of ['/assets/../../hemlig.txt', '/assets/%2e%2e/%2e%2e/hemlig.txt', '/..%2fhemlig.txt', '/assets/..%5c..%5chemlig.txt']) {
      const r = await raw(s.port, p);
      expect([400, 403, 404]).toContain(r.status);
      expect(r.body).not.toMatch(/hemligt/);
    }
    expect((await raw(s.port, '/finns-inte.js')).status).toBe(404);
  });
});

describe('lärardatorn byter adress', () => {
  it('ny LAN-adress godtas utan omstart, okänd värd nekas fortfarande', async () => {
    let set = new Set(['localhost', '127.0.0.1', '10.0.0.5']);
    let t = 0;
    const s = await startRoomServer({ port: 0, distDir: dist, natverk: true, hosts: () => set, now: () => t });
    close = s.close;
    expect((await raw(s.port, '/index.html', { headers: { Host: `10.0.0.5:${s.port}` } })).status).toBe(200);
    expect((await raw(s.port, '/index.html', { headers: { Host: `10.0.0.9:${s.port}` } })).status).toBe(403);
    set = new Set(['localhost', '127.0.0.1', '10.0.0.9']);
    t += 2000;
    expect((await raw(s.port, '/index.html', { headers: { Host: `10.0.0.9:${s.port}` } })).status).toBe(200);
    expect((await raw(s.port, '/index.html', { headers: { Host: `evil.example:${s.port}` } })).status).toBe(403);
  });
});

describe('klockan hoppar bakåt', () => {
  it('ny adress godtas ändå', async () => {
    let set = new Set(['localhost', '127.0.0.1', '10.0.0.5']);
    let t = 100_000;
    const s = await startRoomServer({ port: 0, distDir: dist, natverk: true, hosts: () => set, now: () => t });
    close = s.close;
    set = new Set(['localhost', '127.0.0.1', '10.0.0.7']);
    t = 50_000;
    expect((await raw(s.port, '/index.html', { headers: { Host: `10.0.0.7:${s.port}` } })).status).toBe(200);
  });
});
