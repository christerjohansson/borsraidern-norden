/// <reference lib="webworker" />
import { EngineHost } from './engineHost';
import { initialState, type ToWorker } from './protocol';
import { ALL_COMPANIES } from '../data/companies';
import { WEBB, webbState } from '../edition';

const host = new EngineHost((out) => out.forEach((o) => (self as unknown as Worker).postMessage(o)));
// Webbversionen: bara Stockholmsbörsen och ett spelår.
if (WEBB) { const w = webbState(ALL_COMPANIES); host.state = initialState(w.seeds, w.dayLimit); }
self.onmessage = (e: MessageEvent<ToWorker>) => host.receive(e.data);
