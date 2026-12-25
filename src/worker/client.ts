import type { FromWorker, ToWorker, WorldView, CompanyDetail } from './protocol';
import type { World } from '../engine/types';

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

  constructor(server: string | null = serverFromLocation()) {
    this.t = server ? serverTransport(server) : workerTransport();
    this.t.onMessage((m) => {
      if (m.t === 'snapshot') this.snapshotCbs.forEach((cb) => cb(m.view));
      else if (m.t === 'error') this.errorCbs.forEach((cb) => cb(m.message));
      else if (m.t === 'companyDetail') this.detailCbs.forEach((cb) => cb(m.detail));
      else if (m.t === 'world') { const ws = this.worldWaiters; this.worldWaiters = []; ws.forEach((cb) => cb(m.world)); }
    });
  }
  send(msg: ToWorker) { this.t.send(msg); }
  onSnapshot(cb: (v: WorldView) => void) { this.snapshotCbs.push(cb); }
  onError(cb: (m: string) => void) { this.errorCbs.push(cb); }
  onDetail(cb: (d: CompanyDetail) => void) { this.detailCbs.push(cb); }
  getWorld(): Promise<World> { return new Promise((res) => { this.worldWaiters.push(res); this.send({ t: 'getWorld' }); }); }
}
