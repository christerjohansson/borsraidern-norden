/// <reference lib="webworker" />
import { handleMessage, initialState, type EngineState, type ToWorker, type FromWorker } from './protocol';

let state: EngineState = initialState();
let timer: ReturnType<typeof setInterval> | null = null;
const post = (out: FromWorker[]) => out.forEach((o) => (self as unknown as Worker).postMessage(o));

function schedule() {
  if (timer) clearInterval(timer);
  timer = null;
  if (state.speed > 0) {
    // Upp till 10 uppdateringar per sekund; fler dagar per uppdatering vid högre hastighet.
    const ticksPerSecond = Math.min(10, state.speed);
    const daysPerTick = state.speed / ticksPerSecond;
    timer = setInterval(() => {
      const r = handleMessage(state, { t: 'tick', days: daysPerTick });
      state = r.state;
      post(r.out);
      if (state.speed === 0) schedule();
    }, 1000 / ticksPerSecond);
  }
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const r = handleMessage(state, e.data);
  state = r.state;
  post(r.out);
  if (e.data.t === 'speed' || e.data.t === 'new' || e.data.t === 'load' || e.data.t === 'tick' || e.data.t === 'skipQuarter') schedule();
};
