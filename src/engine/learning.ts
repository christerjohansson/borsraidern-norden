/** Lärande: affärslogg, beteendemått, reflektion efter kedjor, begrepp när de behövs, prestationer och utmaningar. */
import type { ChainState, Reflection, TradeLog, World } from './types';
import type { ChainDef } from './chains';
import { netWorthSEK } from './world';
import { CONCEPT_BY_ID } from '../data/concepts';

const HUMAN = 'p';
const MAX_LOG = 2000;
const lastIndex = (w: World) => w.indexHistory[w.indexHistory.length - 1] ?? 1;

/** När en kedja är slut skapas en reflektion: egen avkastning mot index under perioden och frågor att fundera på. */
export function endChain(w: World, st: ChainState, def: ChainDef): World {
  if (!w.players.some((p) => p.id === HUMAN)) return w;
  const worth = netWorthSEK(w, HUMAN);
  const r: Reflection = {
    id: `ref-${w.nextId}`, chainId: def.id, title: def.title, startDay: st.startDay, endDay: w.day,
    me: st.worthStart > 0 ? worth / st.worthStart - 1 : 0,
    index: st.indexStart > 0 ? lastIndex(w) / st.indexStart - 1 : 0,
    trades: (w.humanTrades ?? []).filter((t) => t.day >= st.startDay).length,
    questions: def.questions, lesson: def.lesson,
  };
  return { ...w, nextId: w.nextId + 1, reflections: [...(w.reflections ?? []), r] };
}

/** Sparar spelarens svar på en reflektion. */
export function reflect(w: World, id: string, answers: string[]): { world: World; error?: string } {
  const r = (w.reflections ?? []).find((x) => x.id === id);
  if (!r) return { world: w, error: 'Reflektionen finns inte.' };
  const clean = answers.slice(0, r.questions.length).map((s) => String(s ?? '').slice(0, 1000));
  return { world: { ...w, reflections: (w.reflections ?? []).map((x) => (x.id === id ? { ...x, answers: clean } : x)) } };
}

/** Loggar en mänsklig affär med kursutvecklingen de senaste 20 dagarna (för flockbeteende). */
export function logTrade(w: World, companyId: string, qty: number, price: number, avgCost: number): World {
  const c = w.companies.find((x) => x.id === companyId);
  const h = c?.history ?? [];
  const ref = h.length > 21 ? h[h.length - 21] : undefined;
  const t: TradeLog = { day: w.day, companyId, qty, price, avgCost, ...(ref && ref > 0 ? { chg20: price / ref - 1 } : {}) };
  const log = [...(w.humanTrades ?? []), t];
  return { ...w, humanTrades: log.length > MAX_LOG ? log.slice(log.length - MAX_LOG) : log };
}

export interface Behaviour {
  trades: number; buys: number; sells: number;
  /** Andel realiserade vinster respektive förluster (Odean). Dispositionseffekt om pgr > plr. */
  pgr: number; plr: number;
  /** Andel köp efter minst 10 % uppgång på 20 dagar. */
  chase: number;
  tradesPerYear: number;
}

/** Beteendemått på spelarens affärer och nuvarande innehav. */
export function behaviour(w: World): Behaviour {
  const log = w.humanTrades ?? [];
  const sells = log.filter((t) => t.qty < 0), buys = log.filter((t) => t.qty > 0);
  const rg = sells.filter((t) => t.price > t.avgCost).length, rl = sells.filter((t) => t.price < t.avgCost).length;
  let pg = 0, pl = 0;
  for (const a of w.accounts) {
    if (a.ownerId !== HUMAN) continue;
    for (const p of a.positions) {
      if (p.qty <= 0) continue;
      const c = w.companies.find((x) => x.id === p.companyId);
      if (!c || c.status === 'bankrupt') continue;
      if (c.price > p.avgCost) pg++; else if (c.price < p.avgCost) pl++;
    }
  }
  const withChg = buys.filter((t) => t.chg20 !== undefined);
  const years = Math.max(1 / 4, w.day / 252);
  return {
    trades: log.length, buys: buys.length, sells: sells.length,
    pgr: rg + pg > 0 ? rg / (rg + pg) : 0, plr: rl + pl > 0 ? rl / (rl + pl) : 0,
    chase: withChg.length ? withChg.filter((t) => (t.chg20 ?? 0) >= 0.1).length / withChg.length : 0,
    tradesPerYear: log.length / years,
  };
}

/** Avkastning för spelaren och NORDENINDEX de senaste `days` dagarna (eller sedan start). */
export function returnsVsIndex(w: World, days?: number): { me: number; index: number } {
  const hh = w.humanHistory ?? [], ih = w.indexHistory;
  if (hh.length < 2 || ih.length < 2) return { me: 0, index: 0 };
  const n = Math.min(days ?? Infinity, hh.length - 1, ih.length - 1);
  const me0 = hh[hh.length - 1 - n], ix0 = ih[ih.length - 1 - n];
  return { me: me0 > 0 ? hh[hh.length - 1] / me0 - 1 : 0, index: ix0 > 0 ? ih[ih.length - 1] / ix0 - 1 : 0 };
}

/** Lägger ett begrepp i kö för förklaring första gången spelaren stöter på det. */
export function seeConcept(w: World, id: string): World {
  const c = w.concepts ?? { seen: [], pending: [] };
  if (!CONCEPT_BY_ID.has(id) || c.seen.includes(id) || c.pending.includes(id)) return w;
  return { ...w, concepts: { seen: c.seen, pending: [...c.pending, id] } };
}
/** Spelaren har läst förklaringen. */
export function ackConcept(w: World, id: string): World {
  const c = w.concepts ?? { seen: [], pending: [] };
  if (!c.pending.includes(id)) return w;
  return { ...w, concepts: { seen: [...c.seen, id], pending: c.pending.filter((x) => x !== id) } };
}
