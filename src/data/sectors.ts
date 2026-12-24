import type { SectorId } from '../engine/types';

export interface Sector {
  id: SectorId;
  namn: string;
  /** 0 = defensiv, 1 = mycket cyklisk. */
  cykliskhet: number;
  typiskEvEbit: number;
  typiskMarginal: number;
  /** Långsiktig årlig tillväxt i efterfrågan. */
  trendTillvaxt: number;
  farg: string;
  /** Normal FoU-budget som andel av omsättningen. */
  baseRd: number;
  /** Normal marknadsföringsbudget som andel av omsättningen. */
  baseMarketing: number;
}

const BASE: Record<string, [number, number]> = {
  bank: [0.01, 0.02], forsakring: [0.01, 0.03], investmentbolag: [0, 0], fastighet: [0, 0.005], verkstad: [0.03, 0.02], fordon: [0.05, 0.03],
  telekom: [0.02, 0.03], it: [0.1, 0.04], spel: [0.12, 0.1], halsovard: [0.01, 0.02], lakemedel: [0.15, 0.05], medtech: [0.08, 0.05],
  ravaror: [0.01, 0.005], energi: [0.01, 0.01], olja: [0.005, 0.005], sjofart: [0, 0.005], detaljhandel: [0.005, 0.04], konsument: [0.02, 0.08],
  livsmedel: [0.01, 0.05], bygg: [0.005, 0.01], skog: [0.01, 0.01], forsvar: [0.06, 0.01], transport: [0.005, 0.01], media: [0.02, 0.06],
};

const RAW: Omit<Sector, 'baseRd' | 'baseMarketing'>[] = [
  { id: 'bank', namn: 'Bank', cykliskhet: 0.5, typiskEvEbit: 10, typiskMarginal: 0.45, trendTillvaxt: 0.03, farg: '#2b6cb0' },
  { id: 'forsakring', namn: 'Försäkring', cykliskhet: 0.3, typiskEvEbit: 12, typiskMarginal: 0.18, trendTillvaxt: 0.03, farg: '#3182ce' },
  { id: 'investmentbolag', namn: 'Investmentbolag', cykliskhet: 0.6, typiskEvEbit: 14, typiskMarginal: 0.6, trendTillvaxt: 0.05, farg: '#1a365d' },
  { id: 'fastighet', namn: 'Fastighet', cykliskhet: 0.5, typiskEvEbit: 20, typiskMarginal: 0.55, trendTillvaxt: 0.03, farg: '#975a16' },
  { id: 'verkstad', namn: 'Verkstad', cykliskhet: 0.8, typiskEvEbit: 15, typiskMarginal: 0.14, trendTillvaxt: 0.04, farg: '#4a5568' },
  { id: 'fordon', namn: 'Fordon', cykliskhet: 0.9, typiskEvEbit: 9, typiskMarginal: 0.1, trendTillvaxt: 0.03, farg: '#2d3748' },
  { id: 'telekom', namn: 'Telekom', cykliskhet: 0.2, typiskEvEbit: 13, typiskMarginal: 0.18, trendTillvaxt: 0.01, farg: '#6b46c1' },
  { id: 'it', namn: 'IT & mjukvara', cykliskhet: 0.5, typiskEvEbit: 22, typiskMarginal: 0.15, trendTillvaxt: 0.08, farg: '#805ad5' },
  { id: 'spel', namn: 'Spel & gaming', cykliskhet: 0.4, typiskEvEbit: 16, typiskMarginal: 0.25, trendTillvaxt: 0.07, farg: '#d53f8c' },
  { id: 'halsovard', namn: 'Hälsovård', cykliskhet: 0.2, typiskEvEbit: 18, typiskMarginal: 0.1, trendTillvaxt: 0.05, farg: '#38a169' },
  { id: 'lakemedel', namn: 'Läkemedel', cykliskhet: 0.1, typiskEvEbit: 20, typiskMarginal: 0.3, trendTillvaxt: 0.06, farg: '#2f855a' },
  { id: 'medtech', namn: 'Medicinteknik', cykliskhet: 0.2, typiskEvEbit: 22, typiskMarginal: 0.2, trendTillvaxt: 0.06, farg: '#48bb78' },
  { id: 'ravaror', namn: 'Råvaror & gruvor', cykliskhet: 0.95, typiskEvEbit: 8, typiskMarginal: 0.2, trendTillvaxt: 0.02, farg: '#b7791f' },
  { id: 'energi', namn: 'Energi & kraft', cykliskhet: 0.5, typiskEvEbit: 12, typiskMarginal: 0.25, trendTillvaxt: 0.04, farg: '#d69e2e' },
  { id: 'olja', namn: 'Olja & gas', cykliskhet: 0.9, typiskEvEbit: 6, typiskMarginal: 0.3, trendTillvaxt: 0.0, farg: '#744210' },
  { id: 'sjofart', namn: 'Sjöfart', cykliskhet: 1.0, typiskEvEbit: 6, typiskMarginal: 0.2, trendTillvaxt: 0.02, farg: '#2c7a7b' },
  { id: 'detaljhandel', namn: 'Detaljhandel', cykliskhet: 0.6, typiskEvEbit: 14, typiskMarginal: 0.08, trendTillvaxt: 0.03, farg: '#e53e3e' },
  { id: 'konsument', namn: 'Konsumentvaror', cykliskhet: 0.4, typiskEvEbit: 16, typiskMarginal: 0.12, trendTillvaxt: 0.03, farg: '#f56565' },
  { id: 'livsmedel', namn: 'Livsmedel', cykliskhet: 0.15, typiskEvEbit: 15, typiskMarginal: 0.08, trendTillvaxt: 0.02, farg: '#ed8936' },
  { id: 'bygg', namn: 'Bygg & anläggning', cykliskhet: 0.85, typiskEvEbit: 11, typiskMarginal: 0.07, trendTillvaxt: 0.03, farg: '#a0aec0' },
  { id: 'skog', namn: 'Skog & papper', cykliskhet: 0.8, typiskEvEbit: 11, typiskMarginal: 0.13, trendTillvaxt: 0.02, farg: '#276749' },
  { id: 'forsvar', namn: 'Försvar & säkerhet', cykliskhet: 0.2, typiskEvEbit: 20, typiskMarginal: 0.12, trendTillvaxt: 0.07, farg: '#4c51bf' },
  { id: 'transport', namn: 'Transport & logistik', cykliskhet: 0.75, typiskEvEbit: 11, typiskMarginal: 0.08, trendTillvaxt: 0.03, farg: '#319795' },
  { id: 'media', namn: 'Media & underhållning', cykliskhet: 0.5, typiskEvEbit: 12, typiskMarginal: 0.12, trendTillvaxt: 0.02, farg: '#b83280' },
];

export const SECTORS: Sector[] = RAW.map((s) => ({ ...s, baseRd: BASE[s.id][0], baseMarketing: BASE[s.id][1] }));

export const SECTOR_BY_ID: Record<SectorId, Sector> = Object.fromEntries(SECTORS.map((s) => [s.id, s])) as Record<SectorId, Sector>;
