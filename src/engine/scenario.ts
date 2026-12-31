/** Spelar ett scenario ur en modd: steg på bestämda dagar och ett mål som prövas när tiden är slut. */
import type { World } from './types';
import type { Scenario } from '../mods/scenario';
import { applyEffect } from './chains';
import { controllersOf } from './group';
import { HUMAN_ID } from './humans';
import { netWorthSEK } from './world';

export interface ScenarioResult { passed: boolean; me: number; index: number; worthSEK: number; banned: boolean }
export const scenarioOf = (w: World): Scenario | undefined => (w.config.scenario ? w.modFile?.scenario : undefined);

/** Startläget: räntan, konjunkturen och kurserna som scenariot börjar med. */
export function beginScenario(w0: World): World {
  const s = scenarioOf(w0);
  if (!s) return w0;
  // Startläget är utgångspunkten, så kursändringen ska inte räknas som en rörelse i index.
  const w1 = applyEffect(w0, s.start);
  const w = { ...w1, companies: w1.companies.map((x) => ({ ...x, history: [...x.history.slice(0, -1), x.price] })) };
  return { ...w, news: [...w.news, { day: 0, title: s.title, body: s.intro, tone: 'neutral' as const }], scenarioState: { worthStart: netWorthSEK(w, HUMAN_ID), indexStart: w.indexHistory[w.indexHistory.length - 1] ?? 1 } };
}

export function stepScenario(w0: World): World {
  const s = scenarioOf(w0), st = w0.scenarioState;
  if (!s || !st || st.result) return w0;
  let w = w0;
  for (const step of s.steps) if (step.day === w.day) {
    w = applyEffect(w, step.effect);
    const companyId = Object.keys(step.effect?.companies ?? {})[0];
    w = { ...w, news: [...w.news, { day: w.day, title: step.title, body: step.body, tone: step.tone, ...(companyId ? { companyId } : {}) }].slice(-500) };
  }
  const banned = !!st.banned || (w.players.find((p) => p.id === HUMAN_ID)?.tradingBanUntil ?? -1) >= 0;
  const worth = netWorthSEK(w, HUMAN_ID);
  const reached = s.goal.kind === 'formogenhet' ? worth >= s.goal.valueSEK : s.goal.kind === 'kontroll' ? controllersOf(w)[s.goal.companyId] === HUMAN_ID : false;
  const broke = worth <= 0;
  if (!reached && !broke && w.day < s.days) return banned !== !!st.banned ? { ...w, scenarioState: { ...st, banned } } : w;
  const me = st.worthStart > 0 ? worth / st.worthStart - 1 : 0;
  const index = st.indexStart > 0 ? (w.indexHistory[w.indexHistory.length - 1] ?? 1) / st.indexStart - 1 : 0;
  const passed = !banned && !broke && (s.goal.kind === 'index' ? me > index : reached);
  return {
    ...w, scenarioState: { ...st, banned, result: { passed, me, index, worthSEK: worth, banned } }, status: passed ? 'mål_uppnått' : 'förlorat',
    news: [...w.news, { day: w.day, title: passed ? `${s.title}: målet är nått` : `${s.title}: målet nåddes inte`, body: s.lesson ?? 'Scenariot är slut.', tone: passed ? 'positiv' as const : 'negativ' as const }].slice(-500),
  };
}
