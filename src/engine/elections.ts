/** Parlamentsval i de nordiska länderna: ett fast schema vart fjärde år och ett utfall ur en egen slumpström. */
import type { Country, World } from './types';
import { createRng } from './rng';

const CYCLE = 4 * 252;
/** Första valet i varje land, i börsdagar från start. */
const FIRST: Record<Country, number> = { FI: 85, IS: 330, NO: 555, DK: 760, SE: 925 };
const TEXT: Record<Country, string> = { SE: 'riksdagsvalet i Sverige', NO: 'stortingsvalet i Norge', DK: 'folketingsvalet i Danmark', FI: 'riksdagsvalet i Finland', IS: 'alltingsvalet på Island' };
export const ELECTION_COUNTRIES = Object.keys(FIRST) as Country[];

/** Nästa valdag i landet, räknat från och med en viss dag. */
export function nextElection(country: Country, day: number): number {
  const first = FIRST[country];
  return day <= first ? first : first + Math.ceil((day - first) / CYCLE) * CYCLE;
}

/** Val hålls inte i kampanjen, som har sin egen tid, eller i ett scenario, där bara moddens steg gäller. */
export const hasElections = (w: World): boolean => w.config.eventFrequency > 0 && !w.config.campaign && !w.config.scenario;

export function stepElections(w0: World): World {
  if (!hasElections(w0)) return w0;
  let w = w0;
  for (const c of ELECTION_COUNTRIES) {
    if (nextElection(c, w.day) !== w.day || !w.companies.some((x) => x.country === c && x.status === 'listed')) continue;
    const r = createRng((w.config.seed * 7919 + w.day * 31 + c.charCodeAt(0) * 257 + c.charCodeAt(1)) >>> 0).next();
    const [title, body, tone, mood] = r < 0.4
      ? [`Tydligt resultat i ${TEXT[c]}`, 'En regering väntas snabbt vara på plats. Marknaden uppskattar beskedet.', 'positiv' as const, 0.06]
      : r < 0.75
        ? [`Jämnt i ${TEXT[c]}`, 'Partierna börjar förhandla. Marknaden avvaktar.', 'neutral' as const, -0.02]
        : [`Oklart läge efter ${TEXT[c]}`, 'Ingen sida har majoritet, och förhandlingarna kan ta månader. Osäkerheten tynger börsen.', 'negativ' as const, -0.08];
    w = { ...w, macro: { ...w.macro, sentiment: Math.max(-1, Math.min(1, w.macro.sentiment + mood)) }, news: [...w.news, { day: w.day, title, body, tone, event: `val-${c}` }].slice(-500) };
  }
  return w;
}
