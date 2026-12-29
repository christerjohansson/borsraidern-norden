import type { FromWorker, ToWorker, WorldView, CompanyDetail, LeaderRow } from './protocol';
import type { World } from '../engine/types';
import type { ResultFile, VerifyResult } from '../classroom/result';

/** Transport mot motorn: Web Worker i webbläsaren eller en lokal server. */
interface Transport { send(msg: ToWorker): void; onMessage(cb: (m: FromWorker) => void): void; close?(): void }

function workerTransport(): Transport {
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  return { send: (m) => worker.postMessage(m), onMessage: (cb) => { worker.onmessage = (e: MessageEvent<FromWorker>) => cb(e.data); } };
}

/** Rummets läge innan och medan spelet pågår (från en spelrumsserver). */
export interface RoomInfo { t: 'room'; code: string; players: { id: string; name: string; color: string; online: boolean }[]; speed: number; day: number; dateLabel: string; status: string; started: boolean; locked?: boolean; leaderboard?: LeaderRow[]; error?: string }
type Incoming = FromWorker | RoomInfo | { t: 'kicked' };

/**
 * Server-Sent Events för svar och POST för meddelanden. Meddelanden skickas i tur och ordning.
 * Med en spelarnyckel (spelrum) skickas nyckeln i X-Nyckel och i adressen till händelseströmmen.
 */
export function serverTransport(base: string, key?: string): Transport & { close(): void } {
  const url = base.replace(/\/$/, '');
  let queue = Promise.resolve();
  let handler: (m: Incoming) => void = () => {};
  const es = new EventSource(key ? `${url}/events?nyckel=${encodeURIComponent(key)}` : `${url}/events`);
  es.onmessage = (e) => handler(JSON.parse(e.data) as Incoming);
  // När sidan lämnas eller laddas om stänger webbläsaren strömmen själv; det är inget fel.
  let leaving = false;
  try { addEventListener('beforeunload', () => { leaving = true; }); addEventListener('pagehide', () => { leaving = true; }); } catch { /* utan window */ }
  // Stänger servern strömmen (fel nyckel, borttagen eller omstartad server) försöker webbläsaren inte igen.
  es.onerror = () => { if (!leaving && es.readyState === EventSource.CLOSED) handler({ t: 'error', message: key ? 'Anslutningen till spelrummet bröts. Anslut igen.' : 'Anslutningen till servern bröts.' }); };
  return {
    send: (m) => {
      queue = queue.then(() => fetch(`${url}/msg`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Nyckel': key } : {}) }, body: JSON.stringify(m) }))
        .then(async (r) => {
          // I ett spelrum kommer motorns fel (422) också över händelseströmmen.
          if (r.ok || (key && r.status === 422)) return;
          const text = key ? (await r.text().catch(() => '')).slice(0, 300) : '';
          handler({ t: 'error', message: text || `Servern svarade ${r.status}.` });
        })
        .catch(() => handler({ t: 'error', message: key ? 'Kunde inte nå spelrummet. Kontrollera att du är ansluten till skolans nät.' : 'Kunde inte nå servern. Kontrollera att den är startad med npm run server.' }));
    },
    onMessage: (cb) => { handler = cb as (m: Incoming) => void; },
    close: () => es.close(),
  };
}

/** Servern anges med ?server=http://localhost:8787, annars körs motorn i en Web Worker. */
export function serverFromLocation(): string | null {
  try { return new URLSearchParams(location.search).get('server'); } catch { return null; }
}

/** Tunn klient mot simuleringsmotorn. */
export class EngineClient {
  private t: Transport;
  private snapshotCbs: ((v: WorldView) => void)[] = [];
  private errorCbs: ((m: string) => void)[] = [];
  private detailCbs: ((d: CompanyDetail) => void)[] = [];
  private worldWaiters: ((w: World) => void)[] = [];
  private resultWaiters: ((f: ResultFile) => void)[] = [];
  private verifyWaiters = new Map<number, (r: VerifyResult) => void>();
  private roomCbs: ((r: RoomInfo) => void)[] = [];
  private kickedCbs: (() => void)[] = [];
  private nextVerify = 0;

  constructor(server: string | null = serverFromLocation(), key?: string) {
    this.t = server ? serverTransport(server, key) : workerTransport();
    this.t.onMessage((m0) => {
      const m = m0 as Incoming;
      if (m.t === 'room') this.roomCbs.forEach((cb) => cb(m));
      else if (m.t === 'kicked') { this.t.close?.(); this.kickedCbs.forEach((cb) => cb()); }
      else if (m.t === 'snapshot') this.snapshotCbs.forEach((cb) => cb(m.view));
      else if (m.t === 'error') this.errorCbs.forEach((cb) => cb(m.message));
      else if (m.t === 'companyDetail') this.detailCbs.forEach((cb) => cb(m.detail));
      else if (m.t === 'world') { const ws = this.worldWaiters; this.worldWaiters = []; ws.forEach((cb) => cb(m.world)); }
      else if (m.t === 'result') { const rs = this.resultWaiters; this.resultWaiters = []; rs.forEach((cb) => cb(m.file)); }
      else if (m.t === 'verified') { const cb = this.verifyWaiters.get(m.index); this.verifyWaiters.delete(m.index); cb?.(m.result); }
    });
  }
  send(msg: ToWorker) { this.t.send(msg); }
  onSnapshot(cb: (v: WorldView) => void) { this.snapshotCbs.push(cb); }
  onError(cb: (m: string) => void) { this.errorCbs.push(cb); }
  onDetail(cb: (d: CompanyDetail) => void) { this.detailCbs.push(cb); }
  /** Spelrummets läge (bara från en spelrumsserver). */
  onRoom(cb: (r: RoomInfo) => void) { this.roomCbs.push(cb); }
  /** Läraren har tagit bort spelaren från rummet. */
  onKicked(cb: () => void) { this.kickedCbs.push(cb); }
  close() { this.t.close?.(); }
  getWorld(): Promise<World> { return new Promise((res) => { this.worldWaiters.push(res); this.send({ t: 'getWorld' }); }); }
  /** Resultatfilen för det pågående klassrumsspelet. */
  result(): Promise<ResultFile> { return new Promise((res) => { this.resultWaiters.push(res); this.send({ t: 'result' }); }); }
  /** Verifierar en resultatfil i motorn (omspelning). */
  verify(file: unknown, code: string, modHash?: string): Promise<VerifyResult> {
    const index = this.nextVerify++;
    return new Promise((res) => { this.verifyWaiters.set(index, res); this.send({ t: 'verify', file, code, modHash, index }); });
  }
}
