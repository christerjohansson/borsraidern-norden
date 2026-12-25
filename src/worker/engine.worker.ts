/// <reference lib="webworker" />
import { EngineHost } from './engineHost';
import type { ToWorker } from './protocol';

const host = new EngineHost((out) => out.forEach((o) => (self as unknown as Worker).postMessage(o)));
self.onmessage = (e: MessageEvent<ToWorker>) => host.receive(e.data);
