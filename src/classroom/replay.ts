/** Omspelning av klassrumsspel: motorn är deterministisk, så samma inställningar och logg ger samma värld. */
import type { CompanySeed, GameConfig, LogEntry, World } from '../engine/types';
import { TRADING_DAYS_PER_YEAR } from '../engine/types';
import type { ModFile } from '../mods/schema';
import { canonicalJson, hash40 } from '../mods/schema';
import { applyAction, stepDay, continueGame, HUMAN_ID } from '../engine/world';
import { startDay, finishDay, seekIntraday } from '../engine/intraday';
import { checkAlerts } from '../engine/watch';
import { newWorld, authorize } from '../worker/protocol';

/** Stänger en pågående börsdag och prövar kurslarmen mot stängningen, som i spelet. */
const closeDay = (w: World): World => (w.intraday ? checkAlerts(finishDay(w)) : w);

/** Stega fram till börsdag `day` och klockslag `f` (1 = efter stängning), med samma regler som spelet. */
function reach(w0: World, day: number, f: number): World {
  let w = w0;
  for (let guard = 0; guard < 100_000 && w.status === 'pågår' && w.day < day; guard++) {
    // Sista steget in i en börsdag där beslutet togs under dagen öppnar dagen; annars en hel dag.
    w = f < 1 && w.day === day - 1 ? startDay(closeDay(w)) : checkAlerts(stepDay(closeDay(w)));
  }
  // Ett avslutat klassrumsspel stannar efter stängning.
  if (w.status === 'slut') return closeDay(w);
  if (w.day !== day) return w;
  if (f < 1) return w.intraday && w.intraday.f <= f ? seekIntraday(w, f) : w;
  return closeDay(w);
}

/** Spelar om ett klassrumsspel och returnerar världen vid (toDay, toF). Kastar fel om loggen inte är spelbar. */
export function replay(cfg: GameConfig, seeds: CompanySeed[], mod: ModFile | undefined, log: LogEntry[], toDay: number, toF = 1): World {
  const r = newWorld(cfg, mod, seeds);
  if ('error' in r) throw new Error(r.error);
  const lastDay = cfg.classroom ? cfg.classroom.years * TRADING_DAYS_PER_YEAR : Infinity;
  let w = r.world;
  let prev = { day: -1, f: 0 };
  for (const e of log) {
    if (e.day < prev.day || (e.day === prev.day && e.f < prev.f)) throw new Error('Loggen går bakåt i tiden.');
    if (e.day > lastDay) throw new Error('Loggen innehåller beslut efter spelets slut.');
    prev = { day: e.day, f: e.f };
    w = reach(w, e.day, e.f);
    if (w.day !== e.day || (e.f < 1 && !w.intraday)) throw new Error(`Loggen går inte att spela om: dag ${e.day} nås inte.`);
    if (e.a.type === 'continue') {
      if (w.status === 'slut') throw new Error('Ett klassrumsspel kan inte fortsätta efter slutet.');
      w = continueGame(w);
      continue;
    }
    // En ärlig logg sparar redan normaliserade åtgärder; en annan ägare i filen är en förfalskning.
    if ('owner' in e.a && (e.a.type === 'startFund' || e.a.type === 'fundTrade' || e.a.type === 'invest') && e.a.owner !== HUMAN_ID)
      throw new Error(`Loggen går inte att spela om: dag ${e.day}: åtgärden gäller en annan spelare.`);
    const auth = authorize(w, e.a);
    if ('error' in auth) throw new Error(`Loggen går inte att spela om: dag ${e.day}: ${auth.error}`);
    const res = applyAction(w, auth.a);
    if (res.error) throw new Error(`Loggen går inte att spela om: dag ${e.day}: ${res.error}`);
    w = res.world;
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
