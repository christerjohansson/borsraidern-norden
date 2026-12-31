/** Flera spelare vid samma dator: turordning, tid mellan rundorna och vinnare i flera kategorier. */
import { TRADING_DAYS_PER_YEAR, type GameConfig, type World } from './types';
import { humans, learningOf } from './humans';
import { controlledMarketCapShare, netWorthSEK, stepDay } from './world';
import { checkAlerts } from './watch';
import { processGrade } from './grade';

/** Spelarnas id. Den första är samma som i enspelarläget. */
export const HOTSEAT_IDS = ['p', 'p2', 'p3', 'p4'];
export const HOTSEAT_COLORS = ['#f6ad55', '#63b3ed', '#68d391', '#f687b3'];
export const TURN_DAYS = [5, 21, 63];
export const HOTSEAT_YEARS = [1, 2, 3, 5];

/** "Ada, Bo och Cia" */
export const joinNames = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} och ${xs[xs.length - 1]}`);

/** Fel i inställningarna, eller undefined när de går att spela. */
export function hotseatError(h: GameConfig['hotseat']): string | undefined {
  if (!h) return undefined;
  if (!Array.isArray(h.seats) || h.seats.length < 2 || h.seats.length > 4) return 'Välj 2–4 spelare.';
  const names = h.seats.map((s) => String(s?.name ?? '').trim());
  if (names.some((n) => !n || n.length > 30)) return 'Varje spelare behöver ett namn på högst 30 tecken.';
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return 'Två spelare kan inte ha samma namn.';
  if (h.seats.some((s, i) => s.id !== HOTSEAT_IDS[i])) return 'Spelarnas ordning är fel.';
  if (!TURN_DAYS.includes(h.turnDays)) return 'En runda är en vecka, en månad eller ett kvartal.';
  if (!HOTSEAT_YEARS.includes(h.years)) return 'Spelet varar 1, 2, 3 eller 5 år.';
  return undefined;
}

/** Ordningen i den här rundan. Vem som börjar växlar, så att ingen alltid handlar först. */
export function turnOrder(w: World): string[] {
  const ids = humans(w).map((p) => p.id);
  const k = ids.length ? (w.hotseat?.round ?? 0) % ids.length : 0;
  return [...ids.slice(k), ...ids.slice(0, k)];
}

/** Den aktiva spelaren är klar. När alla är klara går tiden till nästa runda. */
export function endTurn(w0: World): World {
  const cfg = w0.config.hotseat;
  if (!cfg || !w0.hotseat || w0.status !== 'pågår') return w0;
  const order = turnOrder(w0);
  const i = order.indexOf(w0.hotseat.active);
  if (i < order.length - 1) return { ...w0, hotseat: { ...w0.hotseat, active: order[i + 1] } };
  let w = w0;
  const end = cfg.years * TRADING_DAYS_PER_YEAR;
  for (let d = 0; d < cfg.turnDays && w.status === 'pågår'; d++) {
    w = checkAlerts(stepDay(w));
    if (!w.continuedAfterGoal && w.day >= end) w = finish(w);
  }
  w = { ...w, hotseat: { ...w.hotseat!, round: w0.hotseat.round + 1 } };
  return { ...w, hotseat: { ...w.hotseat!, active: turnOrder(w)[0] } };
}

function finish(w: World): World {
  const best = hotseatAwards(w)[0];
  const names = joinNames(best.winners.map((id) => w.players.find((p) => p.id === id)?.name ?? id));
  return { ...w, status: 'mål_uppnått', news: [...w.news, { day: w.day, title: `${names} har störst förmögenhet`, body: `Spelet är slut efter ${w.config.hotseat!.years} år.`, tone: 'positiv' as const }].slice(-500) };
}

export interface HotseatAward { id: 'formogenhet' | 'affar' | 'makt' | 'process'; title: string; winners: string[]; value: number | null }

/** Vinnarna i varje kategori. Delad seger är möjlig, och en kategori utan underlag har ingen vinnare. */
export function hotseatAwards(w: World): HotseatAward[] {
  const ids = humans(w).map((p) => p.id);
  const award = (id: HotseatAward['id'], title: string, score: (who: string) => number | null, min = -Infinity): HotseatAward => {
    const xs = ids.map((who) => ({ who, v: score(who) })).filter((x): x is { who: string; v: number } => x.v !== null && x.v > min);
    if (!xs.length) return { id, title, winners: [], value: null };
    const value = Math.max(...xs.map((x) => x.v));
    return { id, title, winners: xs.filter((x) => x.v === value).map((x) => x.who), value };
  };
  return [
    award('formogenhet', 'Störst förmögenhet', (who) => Math.round(netWorthSEK(w, who))),
    award('affar', 'Bästa affär', (who) => Math.max(0, ...learningOf(w, who).trades.map((t) => Math.round(t.gainSEK ?? 0))), 0),
    award('makt', 'Mest makt', (who) => controlledMarketCapShare(w, who), 0),
    award('process', 'Bästa beslut', (who) => processGrade(w, who).total),
  ];
}
