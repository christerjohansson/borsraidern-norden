/** Omspelning av klassrumsspel: motorn är deterministisk, så samma inställningar och logg ger samma värld. */
import type { CompanySeed, GameConfig, LogEntry, World } from '../engine/types';
import type { ModFile } from '../mods/schema';
import { canonicalJson, hash40 } from '../mods/schema';
import { applyAction, stepDay, continueGame } from '../engine/world';
import { startDay, finishDay, seekIntraday } from '../engine/intraday';
import { newWorld } from '../worker/protocol';

/** Stega fram till börsdag `day` och klockslag `f` (1 = efter stängning). */
function reach(w0: World, day: number, f: number): World {
  let w = w0;
  for (let guard = 0; guard < 100_000 && w.status === 'pågår'; guard++) {
    if (w.day < day) {
      // Sista steget in i en börsdag där beslutet togs under dagen öppnar dagen.
      w = f < 1 && w.day === day - 1 ? startDay(w) : stepDay(finishDay(w));
      continue;
    }
    break;
  }
  if (w.day !== day) return w;
  if (f < 1) return w.intraday && w.intraday.f <= f ? seekIntraday(w, f) : w;
  return finishDay(w);
}

/** Spelar om ett klassrumsspel och returnerar världen vid (toDay, toF). */
export function replay(cfg: GameConfig, seeds: CompanySeed[], mod: ModFile | undefined, log: LogEntry[], toDay: number, toF = 1): World {
  const r = newWorld(cfg, mod, seeds);
  if ('error' in r) throw new Error(r.error);
  let w = r.world;
  for (const e of log) {
    w = reach(w, e.day, e.f);
    if (e.a.type === 'continue') w = continueGame(w);
    else {
      const res = applyAction(w, e.a);
      if (res.error) throw new Error(`Loggen går inte att spela om: dag ${e.day}: ${res.error}`);
      w = res.world;
    }
    w = { ...w, log: [...(w.log ?? []), e] };
  }
  return reach(w, toDay, toF);
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
/** Kontrollsumma över det som avgör resultatet: kurser, konton och spelare (inte nyheter eller larm). */
export function worldHash(w: World): string {
  return hash40(canonicalJson({
    day: w.day, f: w.intraday ? r6(w.intraday.f) : 1, status: w.status,
    companies: w.companies.map((c) => [c.id, r6(c.price), c.status, c.shareClasses.map((s) => s.shares)]),
    accounts: w.accounts.map((a) => [a.id, r2(a.cashSEK), r2(a.loanSEK), a.positions.map((p) => [p.companyId, p.cls, p.qty, r6(p.avgCost)]), (a.derivs ?? []).map((d) => [d.key, d.qty, r6(d.avgCost)])]),
    players: w.players.map((p) => [p.id, p.karma ?? 0, r6(p.heat ?? 0)]),
  }));
}
