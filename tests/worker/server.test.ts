import { describe, it, expect, afterEach } from 'vitest';
import { request } from 'node:http';
import { startServer } from '../../src/server/http';
import type { FromWorker } from '../../src/worker/protocol';

let close: (() => Promise<void>) | null = null;
afterEach(async () => { await close?.(); close = null; });

/** Läser SSE-strömmen tills `want` meddelanden har kommit. */
async function collect(url: string, want: number, timeoutMs = 20000): Promise<FromWorker[]> {
  const ctrl = new AbortController();
  const res = await fetch(url, { signal: ctrl.signal });
  const reader = res.body!.getReader();
  const out: FromWorker[] = [];
  let buf = '';
  const dec = new TextDecoder();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    while (out.length < want) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const line = chunk.split('\n').find((l) => l.startsWith('data: '));
        if (line) out.push(JSON.parse(line.slice(6)));
      }
    }
  } finally { clearTimeout(t); ctrl.abort(); }
  return out;
}

const cfg = { mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Server' };
const post = (port: number, body: unknown) => fetch(`http://127.0.0.1:${port}/msg`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('lokal server', () => {
  it('nytt spel ger en ögonblicksbild över SSE och meddelanden handläggs i ordning', async () => {
    const s = await startServer(0);
    close = s.close;
    const got = collect(`http://127.0.0.1:${s.port}/events`, 2);
    await new Promise((r) => setTimeout(r, 100));
    expect((await post(s.port, { t: 'new', cfg })).status).toBe(204);
    expect((await post(s.port, { t: 'tick', days: 3 })).status).toBe(204);
    const msgs = await got;
    expect(msgs.map((m) => m.t)).toEqual(['snapshot', 'snapshot']);
    const days = msgs.map((m) => (m.t === 'snapshot' ? m.view.day : -1));
    expect(days).toEqual([0, 3]);
  }, 30000);

  it('nekar ogiltiga meddelanden och okända adresser', async () => {
    const s = await startServer(0);
    close = s.close;
    expect((await fetch(`http://127.0.0.1:${s.port}/msg`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'inte json' })).status).toBe(400);
    expect((await post(s.port, { hej: 1 })).status).toBe(400);
    expect((await fetch(`http://127.0.0.1:${s.port}/okand`)).status).toBe(404);
  });

  it('släpper bara in gränssnitt från den egna datorn (CORS)', async () => {
    const s = await startServer(0);
    close = s.close;
    const ok = await fetch(`http://127.0.0.1:${s.port}/`, { headers: { Origin: 'http://localhost:5173' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const bad = await fetch(`http://127.0.0.1:${s.port}/`, { headers: { Origin: 'https://exempel.se' } });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('kräver JSON, lokal Origin och lokal Host (skydd mot CSRF och DNS-rebinding)', async () => {
    const s = await startServer(0);
    close = s.close;
    const url = `http://127.0.0.1:${s.port}/msg`;
    const text = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ t: 'new', cfg }) });
    expect(text.status).toBe(415);
    const foreign = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://ond.example' }, body: JSON.stringify({ t: 'new', cfg }) });
    expect(foreign.status).toBe(403);
    const status = await new Promise<number>((res) => { const r = request({ host: '127.0.0.1', port: s.port, path: '/', headers: { Host: 'ond.example' } }, (x) => { res(x.statusCode ?? 0); x.resume(); }); r.end(); });
    expect(status).toBe(403);
  });

  it('begränsar hur många dagar ett meddelande får köra', async () => {
    const s = await startServer(0);
    close = s.close;
    const got = collect(`http://127.0.0.1:${s.port}/events`, 2);
    await new Promise((r) => setTimeout(r, 100));
    await post(s.port, { t: 'new', cfg });
    await post(s.port, { t: 'tick', days: 1e9 });
    const msgs = await got;
    expect(msgs[1].t === 'snapshot' ? msgs[1].view.day : -1).toBe(63);
  }, 60000);
});
