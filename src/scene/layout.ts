import type { Country, ListName, SectorId } from '../engine/types';
import { SECTORS } from '../data/sectors';

export interface LayoutInput { id: string; country: Country; sector: SectorId; list: ListName; marketCapSEK: number }
export interface Placed { id: string; x: number; z: number; w: number; h: number; country: Country }

/** Tornhöjd efter börsvärde (logaritmisk med lätt förstärkning av storbolag), 1–120 enheter. */
export function towerHeight(marketCapSEK: number): number {
  const x = Math.max(0, Math.log10(Math.max(1, marketCapSEK)) - 7);
  const h = 0.6 + Math.pow(x, 1.6) * 2.5;
  return Math.min(120, Math.max(1, h));
}
const WIDTH: Record<ListName, number> = { Large: 3.2, Mid: 2.4, Small: 1.8, FirstNorth: 1.3, Growth: 1.3 };
const CELL = 4.4;
/** Stadsdelarnas mittpunkter – ungefär som Norden på kartan. */
export const DISTRICTS: Record<Country, { x: number; z: number; namn: string }> = {
  SE: { x: 0, z: 0, namn: 'Stockholm' },
  FI: { x: 95, z: -20, namn: 'Helsingfors' },
  NO: { x: -90, z: -25, namn: 'Oslo' },
  DK: { x: -45, z: 75, namn: 'Köpenhamn' },
  IS: { x: -165, z: -85, namn: 'Reykjavik' },
};
const sectorOrder = new Map(SECTORS.map((s, i) => [s.id, i]));

/** Placerar torn i ett rutnät per land, sorterade efter bransch och storlek. */
export function layoutCity(companies: LayoutInput[]): Placed[] {
  const out: Placed[] = [];
  for (const country of Object.keys(DISTRICTS) as Country[]) {
    const cs = companies.filter((c) => c.country === country)
      .sort((a, b) => (sectorOrder.get(a.sector)! - sectorOrder.get(b.sector)!) || b.marketCapSEK - a.marketCapSEK || a.id.localeCompare(b.id));
    const cols = Math.max(1, Math.ceil(Math.sqrt(cs.length * 1.3)));
    const rows = Math.ceil(cs.length / cols);
    const d = DISTRICTS[country];
    cs.forEach((c, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      out.push({ id: c.id, country, w: WIDTH[c.list], h: towerHeight(c.marketCapSEK), x: d.x + (col - (cols - 1) / 2) * CELL, z: d.z + (row - (rows - 1) / 2) * CELL });
    });
  }
  return out;
}

/** Storlek på stadsdelens mark (för ön/kajen under tornen). */
export function districtSize(n: number): { w: number; d: number } {
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.3)));
  const rows = Math.ceil(n / cols);
  return { w: cols * CELL + 8, d: rows * CELL + 8 };
}
