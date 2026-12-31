import type { Country } from '../engine/types';
import type { CompanyRow, MapEvent } from '../worker/protocol';
import mapUrl from '../media/norden.webp';
import CAPITALS from '../media/norden-huvudstader.json';
import LANDER from '../media/norden-lander.json';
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

/** Landets färg efter dagens rörelse: grönt upp, rött ned, starkare vid större rörelser (full styrka vid 2 %). */
export function moveFill(change: number): { fill: string; opacity: number } {
  if (!Number.isFinite(change) || Math.abs(change) < 0.0005) return { fill: '#8a938c', opacity: 0.12 };
  return { fill: change > 0 ? '#13824a' : '#d13a3f', opacity: 0.18 + 0.47 * Math.min(1, Math.abs(change) / 0.02) };
}

const EVENT_POS: Record<Exclude<MapEvent['kind'], 'val'>, [number, number]> = { storm: [40, 74], olja: [42, 56], el: [69, 40], hamn: [62.5, 72.5] };
const ELECTION_POS: Record<Country, [number, number]> = { SE: [61, 44], NO: [58, 55], DK: [68, 85.5], FI: [78, 33], IS: [17, 25] };
const COUNTRY_NAME: Record<Country, string> = { SE: 'Sverige', NO: 'Norge', DK: 'Danmark', FI: 'Finland', IS: 'Island' };
const EVENT_NAME: Record<MapEvent['kind'], string> = { storm: 'Storm', olja: 'Oljepriset', el: 'Elpriset', hamn: 'Hamnstrejk', val: 'Val' };
const EVENT_ICON: Record<MapEvent['kind'], string> = {
  storm: 'M4 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M5 16h6a2.5 2.5 0 1 1-2.5 2.5',
  olja: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  el: 'M13 2 5 13h6l-1 9 8-12h-6z',
  hamn: 'M12 7v14M12 7a2.2 2.2 0 1 0 0-4.4A2.2 2.2 0 0 0 12 7zM8 10h8M4 14c0 4 4 7 8 7s8-3 8-7',
  val: 'M4 11h16v10H4zM8 11l2-8h7l-2 8M8 15h8',
};

/** Karta över Norden: länderna färgas efter dagens rörelse, och ett klick på en huvudstad öppnar landets börs. */
export function NordicMap({ companies, onOpenCountry, events = [] }: { companies: CompanyRow[]; onOpenCountry: (c: Country) => void; events?: MapEvent[] }) {
  const markets = nordicMarkets(companies);
  return (<>
    <div class="nmap">
      <img class="nmap-img" src={mapUrl} width={1600} height={1200} alt="Karta över Norden med huvudstäderna Stockholm, Oslo, Köpenhamn, Helsingfors och Reykjavik" draggable={false} />
      <svg class="nmap-land" viewBox="0 0 1600 1200" aria-hidden="true">
        {ORDER.map((c) => markets[c].count > 0 && <path key={c} data-country={c} d={LANDER[c]} {...(({ fill, opacity }) => ({ fill, 'fill-opacity': opacity }))(moveFill(markets[c].change1d))} />)}
      </svg>
      {events.length > 0 && <ul class="nmap-events" aria-hidden="true">
        {events.map((e) => {
          const [x, y] = e.kind === 'val' && e.country ? ELECTION_POS[e.country] : EVENT_POS[e.kind as Exclude<MapEvent['kind'], 'val'>];
          return (
            <li key={`${e.kind}-${e.country ?? ''}`} class={`nmap-event nmap-e-${e.kind}`} style={{ left: `${x}%`, top: `${y}%` }} title={e.title}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={EVENT_ICON[e.kind]} /></svg>
              <span class="nmap-e-text"><b>{EVENT_NAME[e.kind]}</b></span>
            </li>
          );
        })}
      </ul>}
      {ORDER.map((c) => {
        const e = EXCHANGES[c], m = markets[c], p = CAPITALS[c];
        return (
          <div class={`nmap-place nmap-${e.side} nmap-c-${c.toLowerCase()}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} key={c}>
            <span class="nmap-dot" aria-hidden="true" />
            <button type="button" class="nmap-cap" aria-label={`Öppna ${e.exchange}, ${e.city}: ${m.count} noterade bolag, börsvärde ${big(m.capSEK)} kronor, i dag ${pct(m.change1d)}`} onClick={() => onOpenCountry(c)}>
              <b>{e.city}</b>
              <span class="nmap-ex">{e.exchange}</span>
              <span class="nmap-num"><span class="nmap-count">{m.count} noterade</span><span class="nmap-sek"> · {big(m.capSEK)} kr</span> <em class={m.change1d < 0 ? 'down' : 'up'}>{pct(m.change1d)}</em></span>
            </button>
          </div>
        );
      })}
      <span class="nmap-src">Kartdata: Natural Earth</span>
    </div>
    <div class="nmap-below">
      <span class="nmap-legend" aria-hidden="true"><i class="down" />Nedgång <i class="flat" />Stilla <i class="up" />Uppgång i dag</span>
      {events.length > 0 && <ul aria-label="Händelser på kartan">{events.map((e) => <li key={`${e.kind}-${e.country ?? ''}`}><b>{EVENT_NAME[e.kind]}{e.country ? `, ${COUNTRY_NAME[e.country]}` : ''}:</b> {e.title}</li>)}</ul>}
    </div>
  </>);
}

/** Marknadens landsfilter: ett klick på kartan väljer landet; går man till Marknad på annat sätt visas hela Norden igen.
 *  n ändras när filtret ska sättas om, och används som nyckel så att Marknad startar om med det nya filtret. */
export function marketAfter(prev: { country: string; n: number }, country?: Country): { country: string; n: number } {
  if (country) return { country, n: prev.n + 1 };
  return prev.country === 'alla' ? prev : { country: 'alla', n: prev.n + 1 };
}
