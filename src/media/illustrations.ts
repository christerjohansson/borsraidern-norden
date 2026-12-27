import type { NewsItem, SectorId } from '../engine/types';
import { IMAGE_URLS } from './images';

export interface Illustration {
  id: string;
  /** 'photo' om en bildfil finns, annars 'svg' (kodritad) eller reserv via fallback. */
  kind: 'photo' | 'svg';
  /** Sökväg till bildfilen om den finns. */
  src?: string;
  alt: string;
  caption: string;
  /** Illustration att visa när bildfilen saknas. */
  fallback?: string;
}

/** Kodritade reservbilder (src/ui/art/Art.tsx). */
export const SVG_IDS = new Set(['borsgolv', 'fabrik', 'hamn', 'plattform', 'labb', 'stad']);

const RAW: Omit<Illustration, 'kind' | 'src'>[] = [
  { id: 'teamet', alt: 'Ett team i femtiotalsstil med ritningar, räknestickor och en raket i bakgrunden', caption: 'Ledningen samlas kring planerna.' },
  { id: 'valvet', alt: 'En vakt kontrollerar en legitimation framför ett öppet bankvalv', caption: 'Varje pärm har sin egen behörighet.' },
  { id: 'taget', alt: 'Ett ånglok vid en rad stationshus längs en järnväg', caption: 'Ekonomin rullar vidare – station för station.' },
  { id: 'borsgolv', alt: 'Kurstavla på börsgolvet', caption: 'Kurstavlan på börsen.' },
  { id: 'fabrik', alt: 'Fabrik med rykande skorstenar', caption: 'Verkstadsindustrin går för högvarv.' },
  { id: 'hamn', alt: 'Lastfartyg och kranar i en hamn', caption: 'Lastningen pågår i hamnen.' },
  { id: 'plattform', alt: 'Oljeplattform till havs', caption: 'Plattformen på Nordsjön.' },
  { id: 'labb', alt: 'Laboratorium med kolvar och mikroskop', caption: 'Forskarna i laboratoriet.' },
  { id: 'stad', alt: 'Stadssiluett med kyrktorn och kontorshus', caption: 'Huvudkontoren i stadens hjärta.' },
  { id: 'telekom', alt: 'Telekom', caption: 'Telekom.', fallback: 'labb' },
  { id: 'it', alt: 'Datorhallen', caption: 'Datorhallen.', fallback: 'labb' },
  { id: 'spel', alt: 'Spel och nöje', caption: 'Spel och nöje.', fallback: 'stad' },
  { id: 'detaljhandel', alt: 'Varuhuset', caption: 'Varuhuset.', fallback: 'stad' },
  { id: 'livsmedel', alt: 'Laxodlingen', caption: 'Laxodlingen.', fallback: 'hamn' },
  { id: 'bygg', alt: 'Byggarbetsplatsen', caption: 'Byggarbetsplatsen.', fallback: 'fabrik' },
  { id: 'skog', alt: 'Skogen', caption: 'Skogen.', fallback: 'fabrik' },
  { id: 'forsvar', alt: 'Försvarsindustrin', caption: 'Försvarsindustrin.', fallback: 'fabrik' },
  { id: 'transport', alt: 'Godsterminalen', caption: 'Godsterminalen.', fallback: 'taget' },
  { id: 'media', alt: 'Tryckeriet', caption: 'Tryckeriet.', fallback: 'stad' },
  { id: 'energi', alt: 'Vattenkraft och vind', caption: 'Vattenkraft och vind.', fallback: 'plattform' },
  { id: 'fordon', alt: 'Bilfabriken', caption: 'Bilfabriken.', fallback: 'fabrik' },
  { id: 'gruva', alt: 'Gruvan', caption: 'Gruvan.', fallback: 'fabrik' },
  { id: 'forsakring', alt: 'Stormskadan', caption: 'Stormskadan.', fallback: 'valvet' },
  { id: 'centralbank', alt: 'Räntebeskedet', caption: 'Räntebeskedet.', fallback: 'valvet' },
  { id: 'rantebesked', alt: 'Riksbankschefen läser upp räntebeskedet', caption: 'Räntebeskedet läses upp.', fallback: 'centralbank' },
  { id: 'rapportdag', alt: 'Analytiker läser en kvartalsrapport vid kurstavlan', caption: 'Rapportdag på börsen.', fallback: 'borsgolv' },
  { id: 'fastighet-kris', alt: 'Ett kontorshus med skylt om försäljning', caption: 'Fastigheter till salu.', fallback: 'stad' },
  { id: 'stamning', alt: 'En rättssal med advokater och domare', caption: 'Målet tas upp i domstolen.', fallback: 'valvet' },
  { id: 'blankningsrapport', alt: 'En granskare med förstoringsglas över ett bolags räkenskaper', caption: 'Blankarens granskning.', fallback: 'blankning' },
  { id: 'sammanlaggning', alt: 'Tio små aktiebrev som pressas ihop till ett', caption: 'Aktierna läggs samman.', fallback: 'borsgolv' },
  { id: 'bostadspriser', alt: 'Radhus med skyltar om visning', caption: 'Bostadsmarknaden.', fallback: 'stad' },
  { id: 'konvertering', alt: 'Ett obligationsbrev som byts mot aktiebrev vid en disk', caption: 'Konvertibler blir aktier.', fallback: 'emission' },
  { id: 'lagkonjunktur', alt: 'Lågkonjunkturen', caption: 'Lågkonjunkturen.', fallback: 'taget' },
  { id: 'exportboom', alt: 'Exportboomen', caption: 'Exportboomen.', fallback: 'hamn' },
  { id: 'inflation', alt: 'Inflationen', caption: 'Inflationen.', fallback: 'taget' },
  { id: 'olja', alt: 'Oljepriset', caption: 'Oljepriset.', fallback: 'plattform' },
  { id: 'elpris', alt: 'Elpriset', caption: 'Elpriset.', fallback: 'fabrik' },
  { id: 'guld', alt: 'Guldet', caption: 'Guldet.', fallback: 'valvet' },
  { id: 'pandemi', alt: 'Pandemin', caption: 'Pandemin.', fallback: 'stad' },
  { id: 'svart-svan', alt: 'Finanskris', caption: 'Finanskris.', fallback: 'valvet' },
  { id: 'valutakris', alt: 'Valutakrisen', caption: 'Valutakrisen.', fallback: 'valvet' },
  { id: 'ai-boom', alt: 'AI-vågen', caption: 'AI-vågen.', fallback: 'labb' },
  { id: 'strejk', alt: 'Konflikten', caption: 'Konflikten.', fallback: 'fabrik' },
  { id: 'riksdag', alt: 'Politiken', caption: 'Politiken.', fallback: 'stad' },
  { id: 'bud', alt: 'Uppköpsbudet', caption: 'Uppköpsbudet.', fallback: 'teamet' },
  { id: 'budstrid', alt: 'Budstriden', caption: 'Budstriden.', fallback: 'teamet' },
  { id: 'konkurs', alt: 'Konkursen', caption: 'Konkursen.', fallback: 'stad' },
  { id: 'notering', alt: 'Börsintroduktionen', caption: 'Börsintroduktionen.', fallback: 'borsgolv' },
  { id: 'emission', alt: 'Nyemissionen', caption: 'Nyemissionen.', fallback: 'valvet' },
  { id: 'avknoppning', alt: 'Avknoppningen', caption: 'Avknoppningen.', fallback: 'teamet' },
  { id: 'likvidation', alt: 'Likvidationen', caption: 'Likvidationen.', fallback: 'stad' },
  { id: 'blankning', alt: 'Blankningsrapporten', caption: 'Blankningsrapporten.', fallback: 'borsgolv' },
  { id: 'kreditbetyg', alt: 'Kreditbetyget', caption: 'Kreditbetyget.', fallback: 'valvet' },
  { id: 'marginalkrav', alt: 'Marginalkravet', caption: 'Marginalkravet.', fallback: 'borsgolv' },
  { id: 'vd', alt: 'VD-bytet', caption: 'VD-bytet.', fallback: 'teamet' },
  { id: 'tvangsinlosen', alt: 'Tvångsinlösen', caption: 'Tvångsinlösen.', fallback: 'teamet' },
  { id: 'flaggning', alt: 'Flaggningen', caption: 'Flaggningen.', fallback: 'borsgolv' },
  { id: 'utdelning', alt: 'Utdelningen', caption: 'Utdelningen.', fallback: 'teamet' },
  { id: 'rapport-plus', alt: 'Stark rapport', caption: 'Stark rapport.', fallback: 'borsgolv' },
  { id: 'rapport-minus', alt: 'Vinstvarningen', caption: 'Vinstvarningen.', fallback: 'borsgolv' },
  { id: 'stamma', alt: 'Bolagsstämman', caption: 'Bolagsstämman.', fallback: 'teamet' },
  { id: 'lbo', alt: 'Förvärvslånet', caption: 'Förvärvslånet.', fallback: 'valvet' },
  { id: 'startup', alt: 'Riskkapitalet', caption: 'Riskkapitalet.', fallback: 'labb' },
  { id: 'antitrust', alt: 'Konkurrensmålet', caption: 'Konkurrensmålet.', fallback: 'stad' },
  { id: 'krypto', alt: 'Kryptovalutan', caption: 'Kryptovalutan.', fallback: 'labb' },
  { id: 'derivat', alt: 'Terminsbörsen', caption: 'Terminsbörsen.', fallback: 'borsgolv' },
  { id: 'fond', alt: 'Fonden', caption: 'Fonden.', fallback: 'valvet' },
  { id: 'order', alt: 'Jätteordern', caption: 'Jätteordern.', fallback: 'hamn' },
  { id: 'lansering', alt: 'Produktlanseringen', caption: 'Produktlanseringen.', fallback: 'labb' },
  { id: 'nyfabrik', alt: 'Den nya fabriken', caption: 'Den nya fabriken.', fallback: 'fabrik' },
  { id: 'aterkallelse', alt: 'Återkallelsen', caption: 'Återkallelsen.', fallback: 'fabrik' },
  { id: 'itattack', alt: 'It-attacken', caption: 'It-attacken.', fallback: 'labb' },
  { id: 'insider', alt: 'Tipset', caption: 'Tipset.', fallback: 'teamet' },
  { id: 'miljo', alt: 'Utsläppet', caption: 'Utsläppet.', fallback: 'fabrik' },
  { id: 'nedlaggning', alt: 'Sista skiftet', caption: 'Sista skiftet.', fallback: 'fabrik' },
  { id: 'muta', alt: 'Provisionen', caption: 'Provisionen.', fallback: 'valvet' },
  { id: 'prospekt', alt: 'Prospektet', caption: 'Prospektet.', fallback: 'teamet' },
  { id: 'razzia', alt: 'Ekobrottsmyndigheten', caption: 'Ekobrottsmyndigheten.', fallback: 'valvet' },
  { id: 'revisor', alt: 'Revisorn', caption: 'Revisorn.', fallback: 'valvet' },
  { id: 'tillsyn', alt: 'Finansinspektionen', caption: 'Finansinspektionen.', fallback: 'valvet' },
  { id: 'pressuppbad', alt: 'Skandalen', caption: 'Skandalen.', fallback: 'stad' },
  { id: 'tandsticksimperiet', alt: 'Tändsticksimperiet', caption: 'Tändsticksimperiet.', fallback: 'teamet' },
  { id: 'tandsticksfallet', alt: 'Imperiet faller', caption: 'Imperiet faller.', fallback: 'valvet' },
  { id: 'ranta500', alt: 'Räntan 500 procent', caption: 'Räntan 500 procent.', fallback: 'valvet' },
  { id: 'badbank', alt: 'Good bank, bad bank', caption: 'Good bank, bad bank.', fallback: 'valvet' },
  { id: 'itbubblan', alt: 'IT-bubblan', caption: 'IT-bubblan.', fallback: 'borsgolv' },
  { id: 'finanskrisen', alt: 'Finanskrisen', caption: 'Finanskrisen.', fallback: 'borsgolv' },
  { id: 'penningtvatt', alt: 'Tvättade miljarder', caption: 'Tvättade miljarder.', fallback: 'valvet' },
  { id: 'rantechocken', alt: 'Räntechocken', caption: 'Räntechocken.', fallback: 'stad' },
  { id: 'noteringsboom', alt: 'Noteringsboomen', caption: 'Noteringsboomen.', fallback: 'borsgolv' },
  { id: 'valkommen', alt: 'Välkommen till Börsraidern Norden', caption: 'Välkommen till Börsraidern Norden.', fallback: 'stad' },
  { id: 'arsskifte', alt: 'Årsskiftet', caption: 'Årsskiftet.', fallback: 'stad' },
  { id: 'halva-norden', alt: 'Du kontrollerar halva Norden', caption: 'Du kontrollerar halva Norden.', fallback: 'stad' },
  { id: 'spelet-slut', alt: 'Spelet är slut', caption: 'Spelet är slut.', fallback: 'borsgolv' },];

export const ILLUSTRATIONS: Illustration[] = RAW.map((r) => {
  const src = IMAGE_URLS.get(r.id);
  return src ? { ...r, kind: 'photo', src } : { ...r, kind: SVG_IDS.has(r.id) ? 'svg' : 'photo' };
});
const byId = new Map(ILLUSTRATIONS.map((i) => [i.id, i]));

/** Illustrationen som faktiskt visas: bildfilen om den finns, annars den kodritade bilden eller reserven. */
export function resolveIllustration(ill: Illustration): Illustration {
  let cur: Illustration | undefined = ill;
  for (let i = 0; i < 4 && cur; i++) {
    if (cur.src || cur.kind === 'svg') return { ...cur, alt: ill.alt, caption: ill.caption };
    cur = cur.fallback ? byId.get(cur.fallback) : undefined;
  }
  return { ...byId.get('borsgolv')!, alt: ill.alt, caption: ill.caption };
}

const RULES: [RegExp, string][] = [
  [/kurslarm|index/i, 'borsgolv'],
  [/lånevillkor|säljer fastigheter|förfallande lån/i, 'fastighet-kris'],
  [/stämning|förlikning|stäms av/i, 'stamning'],
  [/blankningsrapport/i, 'blankningsrapport'],
  [/lägger samman aktierna/i, 'sammanlaggning'],
  [/bostadspris/i, 'bostadspriser'],
  [/konverter/i, 'konvertering'],
  [/rapport (över|under) förväntan/i, 'rapportdag'],
  [/finansinspektionen|sanktionsavgift|handelsförbud/i, 'tillsyn'],
  [/ekobrottsmyndigheten/i, 'razzia'],
  [/revisor/i, 'revisor'],
  [/tvångsinlösen/i, 'tvangsinlosen'],
  [/budstrid|höjer budet|överbjud/i, 'budstrid'],
  [/budplikt|lägger bud|uppköp|budet på/i, 'bud'],
  [/flaggning/i, 'flaggning'],
  [/blankning/i, 'blankning'],
  [/kreditbetyg/i, 'kreditbetyg'],
  [/marginalkrav/i, 'marginalkrav'],
  [/konkurs/i, 'konkurs'],
  [/likvider/i, 'likvidation'],
  [/knoppar av|affärsområde/i, 'avknoppning'],
  [/noteras|notering|teckningstid/i, 'notering'],
  [/emission/i, 'emission'],
  [/förvärvslån/i, 'lbo'],
  [/vd-lön|ny vd|vd-byte|\bvd\b/i, 'vd'],
  [/extrautdelning|utdelning|återköp/i, 'utdelning'],
  [/rapport över förväntan|höjer prognosen|höjer .* till köp/i, 'rapport-plus'],
  [/rapport under förväntan|vinstvarning|sänker .* till sälj/i, 'rapport-minus'],
  [/konkurrensverket|förbud/i, 'antitrust'],
  [/optionsaffär|option|termin/i, 'derivat'],
  [/krypto|bitcoin/i, 'krypto'],
  [/styrräntan|riksbank|ecb|norges bank|nationalbank|seðlabanki/i, 'centralbank'],
  [/tioåringen|ränta/i, 'centralbank'],
  [/lågkonjunktur|recession/i, 'lagkonjunktur'],
  [/exportboom|högkonjunktur/i, 'exportboom'],
  [/inflation/i, 'inflation'],
  [/oljepriset|olja/i, 'olja'],
  [/elpris/i, 'elpris'],
  [/guld/i, 'guld'],
  [/pandemi/i, 'pandemi'],
  [/svart svan|finanskris/i, 'svart-svan'],
  [/kronan/i, 'valutakris'],
  [/ai-våg/i, 'ai-boom'],
  [/strejk|konflikt/i, 'strejk'],
  [/bankskatt|regeringen|riksdag/i, 'riksdag'],
  [/it-attack/i, 'itattack'],
  [/återkallelse/i, 'aterkallelse'],
  [/lanserar/i, 'lansering'],
  [/ny fabrik/i, 'nyfabrik'],
  [/jätteorder|förlorar viktig kund|order/i, 'order'],
  [/utsläpp|miljö/i, 'miljo'],
  [/lägger ned fabrik/i, 'nedlaggning'],
  [/årsskifte/i, 'arsskifte'],
  [/välkommen/i, 'valkommen'],
  [/spelet är slut/i, 'spelet-slut'],
  [/halva norden/i, 'halva-norden'],
  [/prestation|utmaning/i, 'teamet'],
  [/frakt|rederi|hamn|sjöfart/i, 'hamn'],
  [/lax|havsbruk/i, 'livsmedel'],
  [/massapris/i, 'skog'],
  [/läkemedel|forsk|medicin/i, 'labb'],
  [/kostnadsprogram|förvärv|ledning|styrelse/i, 'teamet'],
];
const SECTOR_ART: Partial<Record<SectorId, string>> = {
  sjofart: 'hamn', olja: 'plattform', energi: 'energi', lakemedel: 'labb', medtech: 'labb', halsovard: 'labb', it: 'it', telekom: 'telekom', spel: 'spel',
  verkstad: 'fabrik', fordon: 'fordon', ravaror: 'gruva', skog: 'skog', bygg: 'bygg', bank: 'valvet', forsakring: 'forsakring', fastighet: 'stad',
  investmentbolag: 'teamet', detaljhandel: 'detaljhandel', konsument: 'detaljhandel', livsmedel: 'livsmedel', forsvar: 'forsvar', transport: 'transport', media: 'media',
};

/** Väljer illustration till en nyhet: nyhetens egen bild, sedan innehåll, bransch, annars börsgolvet. */
export function pickIllustration(news: NewsItem | undefined, sector?: SectorId): Illustration {
  if (news?.image && byId.has(news.image)) return byId.get(news.image)!;
  if (news) {
    for (const [re, id] of RULES) if (re.test(news.title)) return byId.get(id)!;
    if (news.sector && SECTOR_ART[news.sector]) return byId.get(SECTOR_ART[news.sector]!)!;
  }
  if (sector && SECTOR_ART[sector]) return byId.get(SECTOR_ART[sector]!)!;
  return byId.get(news?.tone === 'regel' ? 'teamet' : 'borsgolv')!;
}
export const illustrationById = (id: string) => byId.get(id)!;
