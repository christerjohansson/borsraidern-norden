import type { FromWorker, ToWorker, WorldView, CompanyDetail } from './protocol';
import type { World } from '../engine/types';
import type { ResultFile, VerifyResult } from '../classroom/result';

/** Transport mot motorn: Web Worker i webbläsaren eller en lokal server. */
interface Transport { send(msg: ToWorker): void; onMessage(cb: (m: FromWorker) => void): void }

function workerTransport(): Transport {
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  return { send: (m) => worker.postMessage(m), onMessage: (cb) => { worker.onmessage = (e: MessageEvent<FromWorker>) => cb(e.data); } };
}

/** Server-Sent Events för svar och POST för meddelanden. Meddelanden skickas i tur och ordning. */
export function serverTransport(base: string): Transport {
  const url = base.replace(/\/$/, '');
  let queue = Promise.resolve();
  let handler: (m: FromWorker) => void = () => {};
  const es = new EventSource(`${url}/events`);
  es.onmessage = (e) => handler(JSON.parse(e.data) as FromWorker);
  return {
    send: (m) => {
      queue = queue.then(() => fetch(`${url}/msg`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) }))
        .then((r) => { if (!r.ok) handler({ t: 'error', message: `Servern svarade ${r.status}.` }); })
        .catch(() => handler({ t: 'error', message: 'Kunde inte nå servern. Kontrollera att den är startad med npm run server.' }));
    },
    onMessage: (cb) => { handler = cb; },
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
  private nextVerify = 0;

  constructor(server: string | null = serverFromLocation()) {
    this.t = server ? serverTransport(server) : workerTransport();
    this.t.onMessage((m) => {
      if (m.t === 'snapshot') this.snapshotCbs.forEach((cb) => cb(m.view));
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
  getWorld(): Promise<World> { return new Promise((res) => { this.worldWaiters.push(res); this.send({ t: 'getWorld' }); }); }
  /** Resultatfilen för det pågående klassrumsspelet. */
  result(): Promise<ResultFile> { return new Promise((res) => { this.resultWaiters.push(res); this.send({ t: 'result' }); }); }
  /** Verifierar en resultatfil i motorn (omspelning). */
  verify(file: unknown, code: string, modHash?: string): Promise<VerifyResult> {
    const index = this.nextVerify++;
    return new Promise((res) => { this.verifyWaiters.set(index, res); this.send({ t: 'verify', file, code, modHash, index }); });
  }
}
