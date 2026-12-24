import type { FromWorker, ToWorker, WorldView, CompanyDetail } from './protocol';
import type { World } from '../engine/types';

/** Tunn klient mot simuleringsmotorn i en Web Worker. */
export class EngineClient {
  private worker: Worker;
  private snapshotCbs: ((v: WorldView) => void)[] = [];
  private errorCbs: ((m: string) => void)[] = [];
  private detailCbs: ((d: CompanyDetail) => void)[] = [];
  private worldWaiters: ((w: World) => void)[] = [];

  constructor() {
    this.worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.t === 'snapshot') this.snapshotCbs.forEach((cb) => cb(m.view));
      else if (m.t === 'error') this.errorCbs.forEach((cb) => cb(m.message));
      else if (m.t === 'companyDetail') this.detailCbs.forEach((cb) => cb(m.detail));
      else if (m.t === 'world') { const ws = this.worldWaiters; this.worldWaiters = []; ws.forEach((cb) => cb(m.world)); }
    };
  }
  send(msg: ToWorker) { this.worker.postMessage(msg); }
  onSnapshot(cb: (v: WorldView) => void) { this.snapshotCbs.push(cb); }
  onError(cb: (m: string) => void) { this.errorCbs.push(cb); }
  onDetail(cb: (d: CompanyDetail) => void) { this.detailCbs.push(cb); }
  getWorld(): Promise<World> { return new Promise((res) => { this.worldWaiters.push(res); this.send({ t: 'getWorld' }); }); }
}
