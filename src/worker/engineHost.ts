/** Kör motorn och tidsschemat oberoende av transport (Web Worker eller server). */
import { handleMessage, initialState, type EngineState, type FromWorker, type ToWorker } from './protocol';

export const TICK_MS = 250;
const RESCHEDULE = new Set<ToWorker['t']>(['speed', 'new', 'load', 'tick', 'skipQuarter']);

export class EngineHost {
  state: EngineState = initialState();
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private post: (out: FromWorker[]) => void, private tickMs = TICK_MS) {}

  /** Tar emot ett meddelande, svarar och startar eller stoppar klockan vid behov. */
  receive(msg: ToWorker) {
    const r = handleMessage(this.state, msg);
    this.state = r.state;
    this.post(r.out);
    if (RESCHEDULE.has(msg.t)) this.schedule();
  }

  private schedule() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.state.speed > 0) {
      // Fyra uppdateringar per sekund; hastigheten är börsdagar per minut.
      this.timer = setInterval(() => {
        const r = handleMessage(this.state, { t: 'subtick', dt: this.tickMs });
        this.state = r.state;
        this.post(r.out);
        if (this.state.speed === 0) this.schedule();
      }, this.tickMs);
    }
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}
