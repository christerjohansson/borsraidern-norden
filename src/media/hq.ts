import type { CompanySeed, SectorId } from '../engine/types';
import { CITY_MAPS, type DistrictKind, type District } from './maps';

/** Huvudkontor som ligger i huvudstadsområdet och som är allmänt kända (ungefärliga adresser). */
export const REAL_HQ: Record<string, { address: string; district: string }> = {
  'se-eric': { address: 'Torshamnsgatan 21, Kista', district: 'kista' },
  'se-tel2': { address: 'Torshamnsgatan 17, Kista', district: 'kista' },
  'se-hm': { address: 'Mäster Samuelsgatan 46A', district: 'norrmalm' },
  'se-seb': { address: 'Kungsträdgårdsgatan 8', district: 'norrmalm' },
  'se-shb': { address: 'Kungsträdgårdsgatan 2', district: 'norrmalm' },
  'se-inve': { address: 'Arsenalsgatan 8C', district: 'norrmalm' },
  'se-eqt': { address: 'Regeringsgatan 25', district: 'norrmalm' },
  'se-essity': { address: 'Klarabergsviadukten 63', district: 'norrmalm' },
  'se-bol': { address: 'Klarabergsviadukten 90', district: 'norrmalm' },
  'se-hexa': { address: 'Lilla Bantorget 15', district: 'vasastan' },
  'se-aza': { address: 'Regeringsgatan 103', district: 'vasastan' },
  'se-save': { address: 'Alströmergatan 39', district: 'kungsholmen' },
  'se-secu': { address: 'Lindhagensplan 70', district: 'kungsholmen' },
  'se-indu': { address: 'Storgatan 10', district: 'ostermalm' },
  'se-kinv': { address: 'Skeppsbron 18', district: 'gamlastan' },
  'se-swed': { address: 'Landsvägen 40, Sundbyberg', district: 'solna' },
  'se-telia': { address: 'Stjärntorget 1, Solna', district: 'solna' },
  'se-atco': { address: 'Sickla Industriväg 19, Nacka', district: 'nacka' },
  'se-epi': { address: 'Sickla Industriväg 19, Nacka', district: 'nacka' },
  'se-ska': { address: 'Warfvinges väg 25', district: 'liljeholmen' },
  'fi-nokia': { address: 'Karakaari 7, Esbo', district: 'espoo' },
  'fi-fortum': { address: 'Keilalahdentie 2–4, Esbo', district: 'espoo' },
  'fi-knebv': { address: 'Kartanontie 1, Esbo', district: 'espoo' },
  'fi-nda': { address: 'Satamaradankatu 5', district: 'ruoholahti' },
  'fi-sampo': { address: 'Fabianinkatu 27', district: 'kluuvi' },
  'fi-ste': { address: 'Kanavaranta 1', district: 'katajanokka' },
  'fi-upm': { address: 'Alvar Aallon katu 1', district: 'kluuvi' },
  'fi-elisa': { address: 'Ratavartijankatu 5', district: 'pasila' },
  'dk-maersk': { address: 'Esplanaden 50', district: 'osterbro' },
  'dk-danske': { address: 'Bernstorffsgade 40', district: 'vesterbro' },
  'dk-pndora': { address: 'Havneholmen 17–19', district: 'vesterbro' },
  'dk-carl': { address: 'J.C. Jacobsens Gade 1', district: 'valby' },
  'dk-novo': { address: 'Novo Allé 1, Bagsværd', district: 'soborg' },
  'dk-iss': { address: 'Buddingevej 197, Søborg', district: 'soborg' },
  'no-dnb': { address: 'Dronning Eufemias gate 30', district: 'bjorvika' },
  'no-tel': { address: 'Snarøyveien 30, Fornebu', district: 'fornebu' },
  'no-aker': { address: 'Oksenøyveien 10, Lysaker', district: 'fornebu' },
  'no-nhy': { address: 'Drammensveien 264', district: 'frogner' },
  'no-yar': { address: 'Drammensveien 131', district: 'frogner' },
  'no-ork': { address: 'Drammensveien 149', district: 'frogner' },
  'no-scha': { address: 'Akersgata 55', district: 'sentrum' },
  'is-arion': { address: 'Borgartún 19', district: 'borgartun' },
  'is-isb': { address: 'Hagasmári 3, Kópavogur', district: 'kopavogur' },
  'is-eim': { address: 'Sundabakki 2', district: 'sundahofn' },
};

const KIND: Partial<Record<SectorId, DistrictKind>> = {
  bank: 'finans', forsakring: 'finans', investmentbolag: 'finans', fastighet: 'finans',
  it: 'teknik', spel: 'teknik', telekom: 'teknik', medtech: 'teknik', lakemedel: 'teknik', forsvar: 'teknik',
  verkstad: 'industri', fordon: 'industri', ravaror: 'industri', skog: 'industri', bygg: 'industri', energi: 'industri', olja: 'industri', sjofart: 'industri', transport: 'industri',
};
const hash = (s: string) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export interface Hq { city: string; district: District; address: string; real: boolean; x: number; y: number }

function districtFor(c: Pick<CompanySeed, 'id' | 'country' | 'sector'>): District {
  const map = CITY_MAPS[c.country];
  const real = REAL_HQ[c.id];
  if (real) return map.districts.find((d) => d.id === real.district)!;
  const kind = KIND[c.sector] ?? (hash(c.id) % 2 ? 'centrum' : 'blandat');
  const options = map.districts.filter((d) => d.kind === kind);
  const pool = options.length ? options : map.districts;
  return pool[hash(c.id) % pool.length];
}

/** Huvudkontor för alla bolag: verklig adress när den är känd, annars en fiktiv adress i en stadsdel som passar branschen. */
export function placeAll(companies: Pick<CompanySeed, 'id' | 'country' | 'sector' | 'marketCap'>[]): Map<string, Hq> {
  const out = new Map<string, Hq>();
  const groups = new Map<string, typeof companies>();
  for (const c of companies) {
    const d = districtFor(c);
    const key = `${c.country}:${d.id}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  for (const [key, cs] of groups) {
    const [country, did] = key.split(':') as [CompanySeed['country'], string];
    const map = CITY_MAPS[country];
    const d = map.districts.find((x) => x.id === did)!;
    const [bx, by, bw, bh] = d.box;
    const sorted = [...cs].sort((a, b) => b.marketCap - a.marketCap || a.id.localeCompare(b.id));
    const cols = Math.max(1, Math.ceil(Math.sqrt((sorted.length * bw) / bh)));
    const rows = Math.ceil(sorted.length / cols);
    sorted.forEach((c, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      // Lätt slumpad förskjutning inom rutan så att kvarteren ser organiska ut (deterministiskt).
      const jx = ((hash(c.id + 'x') % 1000) / 1000 - 0.5) * 0.6, jy = ((hash(c.id + 'y') % 1000) / 1000 - 0.5) * 0.6;
      const x = bx + ((col + 0.5 + jx) / cols) * bw;
      const y = by + ((row + 0.5 + jy) / Math.max(rows, 1)) * bh;
      const real = REAL_HQ[c.id];
      const address = real ? real.address : `${d.streets[hash(c.id + 's') % d.streets.length]} ${1 + (hash(c.id + 'n') % 120)}`;
      out.set(c.id, { city: map.city, district: d, address, real: !!real, x, y });
    });
  }
  return out;
}
