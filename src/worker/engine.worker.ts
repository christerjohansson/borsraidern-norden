/// <reference lib="webworker" />
import { handleMessage, initialState, type EngineState, type ToWorker, type FromWorker } from './protocol';

let state: EngineState = initialState();
let timer: ReturnType<typeof setInterval> | null = null;
const TICK_MS = 250;
const post = (out: FromWorker[]) => out.forEach((o) => (self as unknown as Worker).postMessage(o));

function schedule() {
  if (timer) clearInterval(timer);
  timer = null;
  if (state.speed > 0) {
    // Fyra uppdateringar per sekund; hastigheten är börsdagar per minut.
    timer = setInterval(() => {
      const r = handleMessage(state, { t: 'subtick', dt: TICK_MS });
      state = r.state;
      post(r.out);
      if (state.speed === 0) schedule();
    }, TICK_MS);
  }
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const r = handleMessage(state, e.data);
  state = r.state;
  post(r.out);
  if (e.data.t === 'speed' || e.data.t === 'new' || e.data.t === 'load' || e.data.t === 'tick' || e.data.t === 'skipQuarter') schedule();
};
