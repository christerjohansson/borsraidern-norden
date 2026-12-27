/** Centralbanker: räntebesked på fasta beslutsdagar, räntebana och marknadens förväntan. */
import type { CentralBankState, Country, MacroState } from './types';
import { TRADING_DAYS_PER_YEAR } from './types';

/** Beslutsdagar (dag i året) för Riksbanken. Övriga banker är förskjutna några dagar. */
export const DECISION_DAYS = [21, 52, 84, 115, 147, 178, 210, 241];
export const COUNTRIES: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];
export const CB_NAMES: Record<Country, string> = { SE: 'Riksbanken', FI: 'ECB', DK: 'Nationalbanken', NO: 'Norges Bank', IS: 'Seðlabanki' };
const OFFSET: Record<Country, number> = { SE: 0, FI: 1, DK: 2, NO: 3, IS: 1 };

/** Första beslutsdagen efter `day`. */
export function nextDecisionDay(day: number, country: Country): number {
  for (let d = day + 1; d <= day + TRADING_DAYS_PER_YEAR + 1; d++) {
    const inYear = (((d - OFFSET[country]) % TRADING_DAYS_PER_YEAR) + TRADING_DAYS_PER_YEAR) % TRADING_DAYS_PER_YEAR;
    if (DECISION_DAYS.includes(inYear)) return d;
  }
  return day + 1;
}

/** Startläge: skuggräntan är lika med styrräntan och banan är platt. */
export function initCentralBanks(m: MacroState, day: number): CentralBankState[] {
  return COUNTRIES.map((country) => {
    const rate = m.perCountry[country].policyRate;
    return { country, name: CB_NAMES[country], shadowRate: rate, nextDecisionDay: nextDecisionDay(day, country), path: [rate, rate, rate, rate] };
  });
}
