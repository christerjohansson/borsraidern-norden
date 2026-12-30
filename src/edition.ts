/** Utgåvor av spelet: fullversionen och den lättare webbversionen på webbsidan (byggs med vite build --mode webb). */
import { TRADING_DAYS_PER_YEAR, type CompanySeed } from './engine/types';

export const WEBB: boolean = import.meta.env?.VITE_UTGAVA === 'webb';
/** Webbversionen varar ett spelår. */
export const WEBB_DAGAR = TRADING_DAYS_PER_YEAR;
/** Webbversionen har bara bolag från Stockholmsbörsen. */
export const webbBolag = (seeds: CompanySeed[]): CompanySeed[] => seeds.filter((s) => s.country === 'SE');
/** Motorns starttillstånd i webbversionen. */
export const webbState = (seeds: CompanySeed[]) => ({ seeds: webbBolag(seeds), dayLimit: WEBB_DAGAR });
