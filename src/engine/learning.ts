/** Lärande: affärslogg, beteendemått, reflektion efter kedjor, begrepp när de behövs, prestationer och utmaningar. */
import type { ChainState, Reflection, World } from './types';
import type { ChainDef } from './chains';
import { netWorthSEK } from './world';

const HUMAN = 'p';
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
