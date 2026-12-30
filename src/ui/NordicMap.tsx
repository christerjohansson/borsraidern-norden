import type { Country } from '../engine/types';
import type { CompanyRow } from '../worker/protocol';
import mapUrl from '../media/norden.webp';
import CAPITALS from '../media/norden-huvudstader.json';
import { big, pct } from './format';

/** Börsen i varje land, dess huvudstad och var etiketten ligger i förhållande till huvudstadens prick. */
export const EXCHANGES: Record<Country, { city: string; exchange: string; side: 'right' | 'left' | 'above' }> = {
  SE: { city: 'Stockholm', exchange: 'Nasdaq Stockholm', side: 'right' },
  NO: { city: 'Oslo', exchange: 'Oslo Børs', side: 'left' },
  DK: { city: 'Köpenhamn', exchange: 'Nasdaq Copenhagen', side: 'left' },
  FI: { city: 'Helsingfors', exchange: 'Nasdaq Helsinki', side: 'above' },
  IS: { city: 'Reykjavik', exchange: 'Nasdaq Iceland', side: 'right' },
};
const ORDER: Country[] = ['IS', 'NO', 'SE', 'FI', 'DK'];

export interface MarketSummary { count: number; capSEK: number; change1d: number }

/** Noterade bolag, börsvärde och dagens rörelse (viktad på börsvärde) per land. */
export function nordicMarkets(companies: CompanyRow[]): Record<Country, MarketSummary> {
  const out = Object.fromEntries(ORDER.map((c) => [c, { count: 0, capSEK: 0, change1d: 0 }])) as Record<Country, MarketSummary>;
  const moved: Record<string, number> = {};
  for (const c of companies) {
    if (c.status !== 'listed') continue;
    const m = out[c.country];
    m.count += 1;
    m.capSEK += c.marketCapSEK;
    moved[c.country] = (moved[c.country] ?? 0) + c.marketCapSEK * c.change1d;
  }
  for (const c of ORDER) if (out[c].capSEK > 0) out[c].change1d = (moved[c] ?? 0) / out[c].capSEK;
  return out;
}

/** Karta över Norden: ett klick på en huvudstad öppnar landets börs. */
export function NordicMap({ companies, onOpenCountry }: { companies: CompanyRow[]; onOpenCountry: (c: Country) => void }) {
  const markets = nordicMarkets(companies);
  return (
    <div class="nmap">
      <img class="nmap-img" src={mapUrl} width={1600} height={1200} alt="Karta över Norden med huvudstäderna Stockholm, Oslo, Köpenhamn, Helsingfors och Reykjavik" draggable={false} />
      {ORDER.map((c) => {
        const e = EXCHANGES[c], m = markets[c], p = CAPITALS[c];
        return (
          <div class={`nmap-place nmap-${e.side} nmap-c-${c.toLowerCase()}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} key={c}>
            <span class="nmap-dot" aria-hidden="true" />
            <button type="button" class="nmap-cap" aria-label={`Öppna ${e.exchange}, ${e.city}: ${m.count} noterade bolag, börsvärde ${big(m.capSEK)} kronor, i dag ${pct(m.change1d)}`} onClick={() => onOpenCountry(c)}>
              <b>{e.city}</b>
              <span class="nmap-ex">{e.exchange}</span>
              <span class="nmap-num">{m.count} noterade<span class="nmap-sek"> · {big(m.capSEK)} kr</span> <em class={m.change1d < 0 ? 'down' : 'up'}>{pct(m.change1d)}</em></span>
            </button>
          </div>
        );
      })}
      <span class="nmap-src">Kartdata: Natural Earth</span>
    </div>
  );
}

/** Marknadens landsfilter: ett klick på kartan väljer landet; går man till Marknad på annat sätt visas hela Norden igen.
 *  n ändras när filtret ska sättas om, och används som nyckel så att Marknad startar om med det nya filtret. */
export function marketAfter(prev: { country: string; n: number }, country?: Country): { country: string; n: number } {
  if (country) return { country, n: prev.n + 1 };
  return prev.country === 'alla' ? prev : { country: 'alla', n: prev.n + 1 };
}
