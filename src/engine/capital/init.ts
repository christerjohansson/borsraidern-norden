/** Startläget för kapitalmarknaden: en pool av fiktiva startups. */
import type { Country, SectorId } from '../types';
import type { Startup, StartupStage } from './types';
import { createRng, type Rng } from '../rng';

const PREFIX = ['Nordlys', 'Fjäll', 'Havsvind', 'Granit', 'Isberg', 'Myrten', 'Ljung', 'Skär', 'Tallkott', 'Älvdal', 'Polar', 'Kvarts', 'Blåbär', 'Sälen', 'Midnatt', 'Rimfrost', 'Fyrbåk', 'Korp', 'Lodjur', 'Hav', 'Tundra', 'Sol', 'Värn', 'Åsa', 'Glimt', 'Bölja', 'Klipp', 'Ren', 'Vass', 'Ek'];
const SUFFIX = ['Labs', 'Robotics', 'Bio', 'Energi', 'Data', 'Pay', 'Health', 'Systems', 'Tech', 'Analytics', 'Medical', 'Mobility', 'Foods', 'Space', 'Security', 'Games', 'Materials', 'AI'];
const SECTORS: SectorId[] = ['it', 'medtech', 'lakemedel', 'energi', 'spel', 'konsument', 'halsovard', 'livsmedel', 'transport', 'forsvar'];
const COUNTRIES: Country[] = ['SE', 'SE', 'SE', 'FI', 'DK', 'NO', 'NO', 'IS'];
const STAGE_VALUE: Record<StartupStage, number> = { seed: 3e7, A: 1.2e8, B: 4e8, C: 1.2e9, redo: 2.5e9 };

/** countries: länderna som finns i spelet; ett startup i ett annat land flyttas dit (webbversionen har bara Sverige). */
export function newStartup(rng: Rng, id: string, day: number, taken: Set<string>, stage: StartupStage = 'seed', countries?: Country[]): Startup {
  let name = '';
  for (let i = 0; i < 50 && (!name || taken.has(name)); i++) name = `${PREFIX[Math.floor(rng.next() * PREFIX.length)]} ${SUFFIX[Math.floor(rng.next() * SUFFIX.length)]}`;
  if (taken.has(name)) name = `${name} ${id}`;
  taken.add(name);
  const valuationSEK = STAGE_VALUE[stage] * (0.6 + 0.8 * rng.next());
  const sector = SECTORS[Math.floor(rng.next() * SECTORS.length)];
  const picked = COUNTRIES[Math.floor(rng.next() * COUNTRIES.length)];
  const country = !countries?.length || countries.includes(picked) ? picked : countries.includes('SE') ? 'SE' : countries[0];
  return {
    id, name, sector, country,
    stage, valuationSEK, sharesOutstanding: 1_000_000, investors: { grundare: 1_000_000 }, costSEK: {}, foundedDay: day, status: 'aktiv', quality: rng.next(),
  };
}

/** Länderna som har bolag i spelet. */
export const countriesIn = (companies: { country: Country }[]): Country[] => [...new Set(companies.map((c) => c.country))];

/** Ett tjugotal startups i olika faser, deterministiskt från spelets frö. */
export function initStartups(seed: number, countries?: Country[]): Startup[] {
  const rng = createRng((seed * 7919 + 104729) >>> 0);
  const taken = new Set<string>();
  const stages: StartupStage[] = ['seed', 'seed', 'seed', 'seed', 'seed', 'seed', 'seed', 'A', 'A', 'A', 'A', 'A', 'A', 'B', 'B', 'B', 'B', 'C', 'C', 'C'];
  const NEXT: Record<StartupStage, StartupStage> = { seed: 'A', A: 'B', B: 'C', C: 'redo', redo: 'redo' };
  // Var tredje startup tar in pengar redan vid start (rundan stänger efter två månader).
  return stages.map((st, i) => {
    const s = newStartup(rng, `st-${i + 1}`, 0, taken, st, countries);
    return i % 3 === 0 ? { ...s, round: { stage: NEXT[st], pricePerShare: s.valuationSEK / s.sharesOutstanding, amountSEK: s.valuationSEK * 0.25, raisedSEK: 0, closeDay: 42 } } : s;
  });
}
export { STAGE_VALUE };
