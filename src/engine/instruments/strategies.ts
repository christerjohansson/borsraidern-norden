/** Optionsstrategier med ett klick: benen väljs runt dagens kurs och läggs i samma affär. */
import type { World } from '../types';
import { optionKey, optionUnderlyings, parseOptionKey, strikes, underlyingData } from './options';
import { OPTION_CONTRACT } from './trading';

export type StrategyKind = 'kopspread' | 'saljspread' | 'straddle' | 'strangle' | 'butterfly' | 'condor' | 'tackt-kop' | 'skyddande-salj';
export interface StrategyDef { kind: StrategyKind; name: string; text: string }
export const STRATEGIES: StrategyDef[] = [
  { kind: 'kopspread', name: 'Köpspread', text: 'Tror på uppgång: köp en köpoption och sälj en med högre lösen. Begränsad vinst och förlust.' },
  { kind: 'saljspread', name: 'Säljspread', text: 'Tror på nedgång: köp en säljoption och sälj en med lägre lösen.' },
  { kind: 'straddle', name: 'Straddle', text: 'Tror på stor rörelse åt något håll: köp en köp- och en säljoption med samma lösen.' },
  { kind: 'strangle', name: 'Strangle', text: 'Som en straddle men billigare: lösenpriserna ligger en bit från kursen.' },
  { kind: 'butterfly', name: 'Butterfly', text: 'Tror att kursen står still: vinst nära mittenlösen, liten förlust annars.' },
  { kind: 'condor', name: 'Condor', text: 'Som en butterfly men med ett bredare vinstområde.' },
  { kind: 'tackt-kop', name: 'Täckt köpoption', text: 'Äger du aktien kan du sälja en köpoption och få premien. Uppsidan begränsas.' },
  { kind: 'skyddande-salj', name: 'Skyddande säljoption', text: 'Försäkra ett aktieinnehav mot fall genom att köpa en säljoption.' },
];

export interface Leg { key: string; qty: number }

/** Benen för en strategi; köpta ben först så att täckningen byggs upp innan något utfärdas. */
export function strategyLegs(w: World, underlying: string, kind: StrategyKind, expiryDay: number, qty: number): Leg[] | { error: string } {
  if (!optionUnderlyings(w).includes(underlying)) return { error: 'Det finns inga optioner på det underliggande.' };
  if (!Number.isInteger(qty) || qty <= 0) return { error: 'Ange ett positivt helt antal.' };
  const u = underlyingData(w, underlying);
  const k = u ? strikes(u.S) : [];
  if (k.length < 9) return { error: 'Lösenpriser saknas för det underliggande.' };
  return legsFor(underlying, kind, k, expiryDay, qty);
}

/** Benen givet nio lösenpriser (index 4 = vid kursen). Ren funktion som även gränssnittet använder. */
export function legsFor(underlying: string, kind: StrategyKind, k: number[], expiryDay: number, qty: number): Leg[] {
  const C = (i: number, n: number): Leg => ({ key: optionKey(underlying, true, k[i], expiryDay), qty: n * qty });
  const P = (i: number, n: number): Leg => ({ key: optionKey(underlying, false, k[i], expiryDay), qty: n * qty });
  const legs: Record<StrategyKind, Leg[]> = {
    kopspread: [C(4, 1), C(5, -1)],
    saljspread: [P(4, 1), P(3, -1)],
    straddle: [C(4, 1), P(4, 1)],
    strangle: [C(5, 1), P(3, 1)],
    butterfly: [C(3, 1), C(5, 1), C(4, -2)],
    condor: [C(2, 1), C(6, 1), C(3, -1), C(5, -1)],
    'tackt-kop': [C(5, -1)],
    'skyddande-salj': [P(3, 1)],
  };
  return [...legs[kind]].sort((a, b) => b.qty - a.qty);
}

/** Vinst eller förlust vid förfall i det underliggandes valuta, efter nettokostnaden. */
export function payoffAtExpiry(legs: Leg[], spot: number, netCost = 0): number {
  let v = 0;
  for (const l of legs) {
    const o = parseOptionKey(l.key);
    if (!o) continue;
    v += l.qty * OPTION_CONTRACT * Math.max(0, o.call ? spot - o.strike : o.strike - spot);
  }
  return v - netCost;
}
