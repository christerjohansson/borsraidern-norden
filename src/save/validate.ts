import type { World } from '../engine/types';
import { hotseatError } from '../engine/hotseat';
import { migrateWorld } from './migrate';

/** Kontrollerar att ett inläst objekt är en komplett värld. Kastar fel på svenska. */
export function validateWorld(x: unknown): World {
  const w = x as World;
  const bad = (why: string) => new Error(`Sparfilen kunde inte läsas: ${why}`);
  if (!w || typeof w !== 'object') throw bad('filen innehåller inget spel.');
  if (w.version !== 1 && w.version !== 2 && w.version !== 3 && w.version !== 4 && w.version !== 5 && w.version !== 6 && w.version !== 7) throw bad(`versionen (${String(w.version)}) stöds inte av den här versionen av spelet.`);
  const arrays = ['companies', 'accounts', 'players', 'offers', 'news', 'holdings', 'pendingMandatory', 'indexHistory'] as const;
  for (const f of arrays) if (!Array.isArray(w[f])) throw bad(`fältet "${f}" saknas eller är fel.`);
  for (const f of ['day', 'rngState', 'nextId'] as const) if (typeof w[f] !== 'number' || !Number.isFinite(w[f])) throw bad(`fältet "${f}" saknas eller är fel.`);
  for (const f of ['config', 'macro', 'filledToday', 'flowToday'] as const) if (!w[f] || typeof w[f] !== 'object') throw bad(`fältet "${f}" saknas eller är fel.`);
  if (!['pågår', 'mål_uppnått', 'förlorat', 'slut'].includes(w.status)) throw bad('spelets status är okänd.');
  if (!w.companies.length) throw bad('inga bolag i sparfilen.');
  for (const c of w.companies) {
    if (!c || typeof c.id !== 'string' || typeof c.price !== 'number' || !Array.isArray(c.shareClasses) || !Array.isArray(c.history) || !c.highestPaid)
      throw bad(`bolaget "${(c as { name?: string })?.name ?? (c as { id?: string })?.id ?? '?'}" är ofullständigt.`);
  }
  for (const a of w.accounts) if (!a || typeof a.id !== 'string' || !Array.isArray(a.positions) || (a.derivs !== undefined && !Array.isArray(a.derivs)) || typeof a.cashSEK !== 'number') throw bad('ett konto är ofullständigt.');
  for (const f of ['bonds', 'funds', 'startups', 'ipos', 'antitrustCases', 'dilemmas'] as const) if (w[f] !== undefined && !Array.isArray(w[f])) throw bad(`fältet "${f}" är fel.`);
  if (!w.macro.perCountry || !w.macro.fx || !w.macro.sectorDemand) throw bad('makroekonomin saknas.');
  if (w.config.hotseat || w.hotseat) {
    const h = w.hotseat, err = hotseatError(w.config.hotseat);
    if (err || !h || !Number.isInteger(h.round) || h.round < 0 || !w.config.hotseat?.seats.some((s) => s.id === h.active) || !w.players.some((x) => x.id === h.active && x.isHuman)) throw bad('turordningen är fel.');
  }
  return migrateWorld(w);
}
