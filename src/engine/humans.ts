/** Mänskliga spelare (v7): en eller flera människor i samma värld. */
import type { Action, PlayerInfo, PlayerLearning, World } from './types';

/** Id för den första (och i enspelarläget enda) människan. */
export const HUMAN_ID = 'p';

export const emptyLearning = (): PlayerLearning => ({
  trades: [], history: [], reflections: [], concepts: { seen: [], pending: [] }, achievements: [], challenges: [],
  watchlist: [], alerts: [], tips: [], rumours: [], lawsuits: [], shortReports: [],
});

/** Alla mänskliga spelare, i den ordning de gick med. */
export const humans = (w: World): PlayerInfo[] => w.players.filter((p) => p.isHuman);
export const isHuman = (w: World, id: string): boolean => w.players.some((p) => p.id === id && p.isHuman);
/** Fler än en människa: dilemman pausar inte, och tidsfristen gäller. */
export const isMultiplayer = (w: World): boolean => humans(w).length > 1 || !!w.config.room;

/** Aktören bakom en åtgärd: servern sätter den, annars den första människan. */
export const actorOf = (a: Action): string => a.actor ?? HUMAN_ID;

/** En människas listor (tomma om spelaren saknar dem). */
export function learningOf(w: World, id: string): PlayerLearning {
  const l = w.players.find((p) => p.id === id)?.learning;
  return l ?? emptyLearning();
}

/** Ändrar en människas listor. Gör inget om spelaren inte är en människa. */
export function withLearning(w: World, id: string, f: (l: PlayerLearning) => Partial<PlayerLearning>): World {
  if (!isHuman(w, id)) return w;
  return { ...w, players: w.players.map((p) => (p.id === id ? { ...p, learning: { ...(p.learning ?? emptyLearning()), ...f(p.learning ?? emptyLearning()) } } : p)) };
}

/** Kör en funktion för varje människa i tur och ordning. */
export function forEachHuman(w0: World, f: (w: World, id: string) => World): World {
  let w = w0;
  for (const p of humans(w0)) w = f(w, p.id);
  return w;
}

/** Namn som spelaren skriver (fond, holdingbolag): utan styrtecken och vinkelparenteser, högst 40 tecken. */
export const cleanTitle = (s: unknown, fallback: string): string => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40) || fallback;
