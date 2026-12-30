/** Lokal server för motorn: POST /msg tar emot meddelanden, GET /events strömmar svaren (Server-Sent Events). */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { EngineHost } from '../worker/engineHost';
import type { FromWorker, ToWorker } from '../worker/protocol';
import { networkInterfaces } from 'node:os';
import { createGzip, constants as zlibConstants, type Gzip } from 'node:zlib';
import type { Writable } from 'node:stream';
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { Room, MAX_MESSAGE_BYTES, isLoopback, compactJson } from './room';
export { isLoopback, compactJson };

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
    if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { ...h, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Maktspelet – motorn körs. Anslut gränssnittet med ?server=http://localhost:' + (server.address() as AddressInfo).port); return; }
    res.writeHead(404, h); res.end();
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => resolve({
      port: (server.address() as AddressInfo).port,
      close: () => new Promise<void>((r) => { engine.stop(); for (const c of clients) c.end(); server.close(() => r()); }),
    }));
  });
}

// ---------- Spelrum (flerspelare) ----------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };
const JOIN_MAX = 4 * 1024;

/** Värdnamn som servern svarar på: localhost och, i nätläget, datorns egna adresser. Skydd mot DNS-rebinding. */
export function allowedHosts(natverk: boolean): Set<string> {
  const set = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (natverk) {
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) set.add(a.family === 'IPv6' ? `[${a.address.split('%')[0]}]` : a.address);
    }
  }
  return set;
}
/** Datorns adresser i skolans nät (IPv4, utan loopback), för länken i terminalen. */
export function lanAddresses(): string[] {
  return Object.values(networkInterfaces()).flatMap((l) => l ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address);
}
const hostName = (h: string) => (h.startsWith('[') ? h.slice(0, h.indexOf(']') + 1) : h.split(':')[0]).toLowerCase();

/** Läser kroppen som bytes (så att å, ä och ö inte delas mellan bitar). Över gränsen svarar anroparen 413 direkt. */
function readBody(req: IncomingMessage, max: number): Promise<{ body: string; bytes: number } | { over: true } | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    let done = false;
    req.on('data', (chunk: Buffer) => {
      if (done) return;
      bytes += chunk.length;
      if (bytes > max) { done = true; req.pause(); resolve({ over: true }); return; }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!done) { done = true; resolve({ body: Buffer.concat(chunks).toString('utf8'), bytes }); } });
    req.on('error', () => { if (!done) { done = true; resolve(null); } });
  });
}

/** Hoppa över en ögonblicksbild när klienten inte hinner läsa (nästa bild innehåller allt). */
const BACKPRESSURE_BYTES = 2 * 1024 * 1024;

/** Statisk fil ur dist/. Sökvägar med .., bakåtsnedstreck eller nollbyte nekas. */
function serveStatic(distDir: string, pathname: string, res: ServerResponse) {
  let p: string;
  try { p = decodeURIComponent(pathname); } catch { res.writeHead(400, SECURITY); res.end(); return; }
  if (p.includes('\0') || p.includes('\\') || p.split('/').includes('..')) { res.writeHead(403, SECURITY); res.end('Förbjuden sökväg'); return; }
  // Eleverna öppnar adressen utan sökväg och hamnar på anslutningssidan.
  if (p === '/') { res.writeHead(302, { ...SECURITY, Location: '/anslut' }); res.end(); return; }
  if (p === '/larare' || p === '/anslut') p = '/index.html';
  const root = resolve(distDir);
  const file = resolve(root, `.${p}`);
  if (!file.startsWith(root + sep)) { res.writeHead(403, SECURITY); res.end('Förbjuden sökväg'); return; }
  let data: Buffer;
  try { if (!statSync(file).isFile()) throw new Error(); data = readFileSync(file); } catch { res.writeHead(404, SECURITY); res.end('Finns inte'); return; }
  const type = MIME[extname(file).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, { ...SECURITY, 'Content-Type': type, 'Cache-Control': type.startsWith('text/html') ? 'no-store' : 'public, max-age=3600' });
  res.end(data);
}

/**
 * Server för spelrum: levererar gränssnittet från dist/ och tar emot meddelanden med spelarnyckel.
 * Lokal som standard; med natverk lyssnar den på alla nätverkskort men svarar bara på datorns egna adresser.
 * Lärarnyckeln gäller bara från den egna datorn.
 */
export function startRoomServer(opts: { port?: number; natverk?: boolean; distDir?: string; room?: Room; isLocalAddress?: (addr: string | undefined) => boolean; hosts?: () => Set<string>; now?: () => number } = {}): Promise<{ port: number; room: Room; close: () => Promise<void> }> {
  const room = opts.room ?? new Room();
  const natverk = !!opts.natverk;
  // Datorns adresser läses om när en okänd värd dyker upp (högst en gång per sekund),
  // så att servern fortsätter fungera om lärardatorn byter nätverk eller får en ny adress.
  const readHosts = opts.hosts ?? (() => allowedHosts(natverk));
  // Monoton klocka: en ändrad systemtid (till exempel efter byte av nätverk) får inte låsa omläsningen.
  const now = opts.now ?? (() => performance.now());
  let allowed = readHosts();
  let readAt = now();
  const hostAllowed = (h: string) => {
    if (allowed.has(h)) return true;
    const since = now() - readAt;
    if (since >= 0 && since < 1000) return false;
    allowed = readHosts();
    readAt = now();
    return allowed.has(h);
  };
  const distDir = opts.distDir ?? resolve(process.cwd(), 'dist');
  const isLocal = opts.isLocalAddress ?? isLoopback;
  const streams = new Set<ServerResponse>();

  async function route(req: IncomingMessage, res: ServerResponse) {
    const host = req.headers.host ?? '';
    if (!hostAllowed(hostName(host))) { res.writeHead(403, SECURITY); res.end('Fel värd'); return; }
    // Gränssnittet levereras av servern själv, så Origin måste vara samma som Host (ingen CORS).
    if (req.headers.origin !== undefined && req.headers.origin !== `http://${host}`) { res.writeHead(403, SECURITY); res.end('Fel ursprung'); return; }
    const url = new URL(req.url ?? '/', 'http://rum.invalid');
    const remote = req.socket.remoteAddress;
    const reply = (status: number, body?: unknown) => {
      if (res.headersSent) { res.end(); return; }
      if (body === undefined) { res.writeHead(status, SECURITY); res.end(); return; }
      const text = typeof body === 'string' ? body : JSON.stringify(body);
      res.writeHead(status, { ...SECURITY, 'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(text);
    };
    const hostKeyFromElsewhere = (key: string | undefined) => !!key && key === room.hostKey && !isLocal(remote);
    if (req.method === 'POST' && (url.pathname === '/join' || url.pathname === '/msg')) {
      if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) return reply(415, 'Kräver application/json');
      const key = url.pathname === '/msg' ? String(req.headers['x-nyckel'] ?? '') || undefined : undefined;
      if (url.pathname === '/msg' && !key) return reply(401, 'Nyckel saknas');
      if (hostKeyFromElsewhere(key)) return reply(403, 'Lärarnyckeln fungerar bara på lärarens dator.');
      const max = url.pathname === '/join' ? JOIN_MAX : MAX_MESSAGE_BYTES;
      const b = await readBody(req, max);
      if (!b) return reply(400, 'Ogiltig förfrågan');
      if ('over' in b) { res.setHeader('Connection', 'close'); reply(413, 'Meddelandet är för stort'); req.destroy(); return; }
      let msg: unknown;
      try { msg = JSON.parse(b.body); } catch { return reply(400, 'Ogiltig JSON'); }
      if (url.pathname === '/join') {
        const m = (msg ?? {}) as { code?: unknown; name?: unknown };
        const r = room.join(String(m.code ?? ''), String(m.name ?? ''), remote);
        return 'error' in r ? reply(r.status, r.error) : reply(200, { ...r, code: room.code });
      }
      const r = room.handle(key, msg, b.bytes);
      return r.error ? reply(r.status, r.error) : reply(r.status);
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      const key = url.searchParams.get('nyckel') ?? undefined;
      if (hostKeyFromElsewhere(key)) return reply(403, 'Lärarnyckeln fungerar bara på lärarens dator.');
      const gzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
      const out: Writable = gzip ? createGzip({ flush: zlibConstants.Z_SYNC_FLUSH }) : res;
      // Det första meddelandet skickas av subscribe, innan huvudet är skrivet: buffra tills nyckeln är godkänd.
      const pending: string[] = [];
      let ready = false;
      const write = (line: string, drop: boolean) => {
        if (!ready) { pending.push(line); return; }
        // En klient som inte hinner läsa får hoppa över ögonblicksbilder, men aldrig besked om fel eller borttagning.
        if (drop && (out.writableLength > BACKPRESSURE_BYTES || res.writableLength > BACKPRESSURE_BYTES)) return;
        out.write(line);
      };
      const off = room.subscribe(key, (o, json) => write(`data: ${json ?? compactJson(o)}\n\n`, o.t === 'snapshot' || o.t === 'room'), () => out.end());
      if (!off) return reply(401, 'Okänd eller saknad nyckel');
      res.writeHead(200, { ...SECURITY, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', Connection: 'keep-alive', ...(gzip ? { 'Content-Encoding': 'gzip' } : {}) });
      if (gzip) (out as Gzip).pipe(res);
      ready = true;
      streams.add(res);
      out.write(': ansluten\n\n');
      for (const line of pending) out.write(line);
      const beat = setInterval(() => out.write(': puls\n\n'), 15000);
      beat.unref?.();
      req.on('close', () => { clearInterval(beat); off(); streams.delete(res); if (gzip) out.end(); });
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(distDir, url.pathname, res);
    reply(405);
  }

  const server = createServer((req, res) => {
    // Ett fel i en enskild förfrågan (till exempel en ogiltig adress) får aldrig stoppa servern.
    route(req, res).catch(() => { try { if (!res.headersSent) { res.writeHead(400, SECURITY); res.end('Ogiltig förfrågan'); } else res.end(); } catch { /* anslutningen är redan stängd */ } });
  });
  server.on('clientError', (_err, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); else socket.destroy(); });
  return new Promise((done) => {
    server.listen(opts.port ?? 8788, natverk ? '0.0.0.0' : '127.0.0.1', () => done({
      port: (server.address() as AddressInfo).port,
      room,
      close: () => new Promise<void>((r) => { room.stop(); for (const s of streams) s.end(); server.closeAllConnections?.(); server.close(() => r()); }),
    }));
  });
}
