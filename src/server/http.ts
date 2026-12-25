/** Lokal server för motorn: POST /msg tar emot meddelanden, GET /events strömmar svaren (Server-Sent Events). */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { EngineHost } from '../worker/engineHost';
import type { FromWorker, ToWorker } from '../worker/protocol';

const MAX_BODY = 32 * 1024 * 1024;
/** Längsta tid ett enskilt meddelande får köra motorn (ett kvartal). */
const MAX_TICK_DAYS = 63;
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const cors = (req: IncomingMessage) => {
  const origin = req.headers.origin ?? '';
  // Bara gränssnitt från den egna datorn får ansluta.
  return LOCAL_ORIGIN.test(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
};
/** Begränsar meddelanden som annars kan låsa servern länge. */
function sanitize(msg: ToWorker): ToWorker {
  if (msg.t === 'tick') return { t: 'tick', days: Math.max(0, Math.min(MAX_TICK_DAYS, Math.floor(Number(msg.days)) || 0)) };
  if (msg.t === 'subtick') return { t: 'subtick', dt: Math.max(0, Math.min(60_000, Number(msg.dt) || 0)) };
  return msg;
}

export function startServer(port = 8787, host = '127.0.0.1'): Promise<{ port: number; close: () => Promise<void> }> {
  const clients = new Set<ServerResponse>();
  let last: FromWorker | null = null;
  const engine = new EngineHost((out) => {
    for (const o of out) {
      if (o.t === 'snapshot') last = o;
      const line = `data: ${JSON.stringify(o)}\n\n`;
      for (const c of clients) c.write(line);
    }
  });
  const server = createServer((req, res) => {
    const h = cors(req);
    // Skydd mot DNS-rebinding: bara lokala värdnamn.
    if (!LOCAL_HOST.test(req.headers.host ?? '')) { res.writeHead(403); res.end('Fel värd'); return; }
    if (req.method === 'OPTIONS') { res.writeHead(204, h); res.end(); return; }
    if (req.method === 'GET' && req.url === '/events') {
      res.writeHead(200, { ...h, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': ansluten\n\n');
      if (last) res.write(`data: ${JSON.stringify(last)}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (req.method === 'POST' && req.url === '/msg') {
      // Skydd mot CSRF: kräv JSON (tvingar fram en CORS-förfrågan) och lokal Origin om den anges.
      if (req.headers.origin !== undefined && !LOCAL_ORIGIN.test(req.headers.origin)) { res.writeHead(403, h); res.end('Fel ursprung'); return; }
      if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) { res.writeHead(415, h); res.end('Kräver application/json'); return; }
      let body = '';
      let size = 0;
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => { size += chunk.length; if (size > MAX_BODY) { res.writeHead(413, h); res.end(); req.destroy(); } else body += chunk; });
      req.on('end', () => {
        if (res.writableEnded) return;
        let msg: ToWorker;
        try { msg = JSON.parse(body) as ToWorker; } catch { res.writeHead(400, h); res.end('Ogiltig JSON'); return; }
        if (!msg || typeof msg !== 'object' || typeof (msg as { t?: unknown }).t !== 'string') { res.writeHead(400, h); res.end('Okänt meddelande'); return; }
        engine.receive(sanitize(msg));
        res.writeHead(204, h); res.end();
      });
      return;
    }
    if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { ...h, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Börsraidern Norden – motorn körs. Anslut gränssnittet med ?server=http://localhost:' + (server.address() as AddressInfo).port); return; }
    res.writeHead(404, h); res.end();
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => resolve({
      port: (server.address() as AddressInfo).port,
      close: () => new Promise<void>((r) => { engine.stop(); for (const c of clients) c.end(); server.close(() => r()); }),
    }));
  });
}
