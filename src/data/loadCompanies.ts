import type { CompanySeed, Country, Currency, DataQuality, ListName } from '../engine/types';
import { SECTOR_BY_ID } from './sectors';

const COUNTRIES: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];
const CURRENCIES: Currency[] = ['SEK', 'EUR', 'DKK', 'NOK', 'ISK'];
const LISTS: ListName[] = ['Large', 'Mid', 'Small', 'FirstNorth', 'Growth'];
const QUALITIES: DataQuality[] = ['känd', 'uppskattad', 'fiktiv'];

/** Validerar rådata och returnerar typade bolag. Kastar fel på svenska som namnger bolag och fält. */
export function loadCompanies(raw: unknown[]): CompanySeed[] {
  const seen = new Set<string>();
  return raw.map((r, i) => {
    const o = r as Record<string, unknown>;
    const who = typeof o?.name === 'string' ? `${o.name}` : `rad ${i}`;
    const fail = (field: string, why: string): never => {
      throw new Error(`Ogiltigt bolag "${who}": fältet ${field} ${why}`);
    };
    for (const f of ['id', 'name', 'ticker'] as const) {
      if (typeof o[f] !== 'string' || (o[f] as string).length === 0) fail(f, 'saknas');
    }
    if (!COUNTRIES.includes(o.country as Country)) fail('country', 'är okänt');
    if (!CURRENCIES.includes(o.currency as Currency)) fail('currency', 'är okänd');
    if (!LISTS.includes(o.list as ListName)) fail('list', 'är okänd');
    if (!(typeof o.sector === 'string' && o.sector in SECTOR_BY_ID)) fail('sector', 'är okänd');
    if (!QUALITIES.includes(o.dataQuality as DataQuality)) fail('dataQuality', 'måste vara känd, uppskattad eller fiktiv');
    for (const f of ['marketCap', 'revenue'] as const) {
      if (typeof o[f] !== 'number' || !(o[f] as number > 0)) fail(f, 'måste vara ett positivt tal');
    }
    for (const f of ['ebit', 'netDebt', 'dividendPerShare'] as const) {
      if (typeof o[f] !== 'number' || !Number.isFinite(o[f])) fail(f, 'måste vara ett tal');
    }
    const sc = o.shareClasses;
    if (!Array.isArray(sc) || sc.length === 0) fail('shareClasses', 'måste innehålla minst ett aktieslag');
    for (const c of sc as Record<string, unknown>[]) {
      if (typeof c.cls !== 'string' || !(typeof c.shares === 'number' && c.shares > 0) || !(typeof c.votesPerShare === 'number' && c.votesPerShare >= 0) || typeof c.listed !== 'boolean')
        fail('shareClasses', 'innehåller ett ogiltigt aktieslag');
    }
    if (!(sc as { listed: boolean }[]).some((c) => c.listed)) fail('shareClasses', 'måste ha minst ett noterat aktieslag');
    if (seen.has(o.id as string)) fail('id', `är en dubblett (${o.id})`);
    seen.add(o.id as string);
    return o as unknown as CompanySeed;
  });
}
