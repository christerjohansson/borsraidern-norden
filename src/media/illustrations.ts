import type { NewsItem, SectorId } from '../engine/types';

export interface Illustration {
  id: string;
  kind: 'photo' | 'svg';
  /** Sökväg för foton (relativt webbroten). */
  src?: string;
  alt: string;
  caption: string;
}

export const ILLUSTRATIONS: Illustration[] = [
  { id: 'teamet', kind: 'photo', src: 'img/teamet.jpg', alt: 'Ett team i femtiotalsstil med ritningar, räknestickor och en raket i bakgrunden', caption: 'Ledningen samlas kring planerna.' },
  { id: 'valvet', kind: 'photo', src: 'img/valvet.jpg', alt: 'En vakt kontrollerar en legitimation framför ett öppet bankvalv', caption: 'Varje pärm har sin egen behörighet.' },
  { id: 'taget', kind: 'photo', src: 'img/taget.jpg', alt: 'Ett ånglok vid en rad stationshus längs en järnväg', caption: 'Ekonomin rullar vidare – station för station.' },
  { id: 'borsgolv', kind: 'svg', alt: 'Kurstavla på börsgolvet', caption: 'Kurstavlan på börsen.' },
  { id: 'fabrik', kind: 'svg', alt: 'Fabrik med rykande skorstenar', caption: 'Verkstadsindustrin går för högvarv.' },
  { id: 'hamn', kind: 'svg', alt: 'Lastfartyg och kranar i en hamn', caption: 'Lastningen pågår i hamnen.' },
  { id: 'plattform', kind: 'svg', alt: 'Oljeplattform till havs', caption: 'Plattformen på Nordsjön.' },
  { id: 'labb', kind: 'svg', alt: 'Laboratorium med kolvar och mikroskop', caption: 'Forskarna i laboratoriet.' },
  { id: 'stad', kind: 'svg', alt: 'Stadssiluett med kyrktorn och kontorshus', caption: 'Huvudkontoren i stadens hjärta.' },
];
const byId = new Map(ILLUSTRATIONS.map((i) => [i.id, i]));

const RULES: [RegExp, string][] = [
  [/rapport (över|under) förväntan|analytiker|index/i, 'borsgolv'],
  [/bud|uppköp|tvångsinlösen|flaggning|budplikt|vd|ledning|styrelse|kostnadsprogram|förvärv|återköp|utdelning/i, 'teamet'],
  [/ränt|bank|riksbank|ecb|norges bank|nationalbank|seðlabanki|skatt|vite|försäkring|blankning|marginalkrav|konkurs/i, 'valvet'],
  [/konjunktur|recession|tillväxt|inflation|årsskifte|kvartal|export|ekonomi|pandemi|kris/i, 'taget'],
  [/olj|gas|plattform|nordsjö/i, 'plattform'],
  [/frakt|rederi|hamn|sjöfart|lax/i, 'hamn'],
  [/läkemedel|forsk|labb|medicin|ai-våg|teknik/i, 'labb'],
  [/order|fabrik|verkstad|strejk|industri|el(pris)?/i, 'fabrik'],
];
const SECTOR_ART: Partial<Record<SectorId, string>> = {
  sjofart: 'hamn', olja: 'plattform', energi: 'plattform', lakemedel: 'labb', medtech: 'labb', it: 'labb', halsovard: 'labb',
  verkstad: 'fabrik', fordon: 'fabrik', ravaror: 'fabrik', skog: 'fabrik', bygg: 'fabrik', bank: 'valvet', forsakring: 'valvet', fastighet: 'stad', investmentbolag: 'teamet',
};

/** Väljer illustration till en nyhet: först efter innehåll, sedan bransch, annars börsgolvet. */
export function pickIllustration(news: NewsItem | undefined, sector?: SectorId): Illustration {
  if (news) {
    for (const [re, id] of RULES) if (re.test(news.title)) return byId.get(id)!;
    if (news.sector && SECTOR_ART[news.sector]) return byId.get(SECTOR_ART[news.sector]!)!;
  }
  if (sector && SECTOR_ART[sector]) return byId.get(SECTOR_ART[sector]!)!;
  return byId.get(news?.tone === 'regel' ? 'teamet' : 'borsgolv')!;
}
export const illustrationById = (id: string) => byId.get(id)!;
