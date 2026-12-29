/**
 * Nycklar för spelrum i webbläsarfliken (sessionStorage): de överlever en omladdning men inte att fliken stängs,
 * och de syns aldrig i adressfältet.
 */
import type { Joined } from './Join';

const TEACHER = 'borsraidern-larare';
const SEAT = 'borsraidern-plats';
const get = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* lagring kan saknas */ } };

/** Lärarnyckeln: tas ur adressen (och tas bort därifrån), annars den som sparats i fliken. */
export function teacherKey(): string {
  try {
    const q = new URLSearchParams(location.search).get('nyckel');
    if (q && /^[0-9a-f]{32}$/.test(q)) {
      set(TEACHER, q);
      history.replaceState(null, '', location.pathname);
      return q;
    }
  } catch { /* utan location */ }
  return get(TEACHER) ?? '';
}

export function saveSeat(j: Joined) { set(SEAT, JSON.stringify(j)); }
export function clearSeat() { set(SEAT, null); }
/** Elevens plats i spelrummet på den här servern, om fliken redan har anslutit. */
export function savedSeat(server: string): Joined | null {
  try {
    const j = JSON.parse(get(SEAT) ?? 'null') as Joined | null;
    return j && j.server === server && typeof j.key === 'string' && typeof j.playerId === 'string' ? j : null;
  } catch { return null; }
}
