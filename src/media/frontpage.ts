import type { NewsItem } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { pickIllustration, illustrationById, type Illustration } from './illustrations';
import { gameDate } from './calendar';
import { COUNTRY_NAMES } from '../ui/format';
import { CHAIN_BY_ID } from '../engine/chains';

export interface Article { headline: string; subhead?: string; body: string[]; image: Illustration; companyId?: string; tone: NewsItem['tone']; chainId?: string; person?: string }
export interface FrontPage {
  masthead: string; city: string; date: string; price: string; weather: string;
  /** Extra upplaga när en historisk kris är huvudnyhet. */
  special?: { title: string; era: string };
  lead: Article; columns: Article[]; quote: string; market: { label: string; value: string; change?: number }[];
}

const PRIORITY: Record<NewsItem['tone'], number> = { regel: 3, negativ: 2, positiv: 2, neutral: 1 };
const hash = (s: string) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
const pick = <T>(xs: T[], key: string) => xs[hash(key) % xs.length];

export function weatherFor(sentiment: number): string {
  if (sentiment > 0.4) return 'Soligt, köptryck';
  if (sentiment > 0.1) return 'Uppehåll, optimism';
  if (sentiment > -0.1) return 'Växlande molnighet';
  if (sentiment > -0.4) return 'Mulet, säljtryck';
  return 'Storm på börsen';
}

const CONTEXT: Record<NewsItem['tone'], string[]> = {
  regel: [
    'Affären följs noga av Aktiemarknadsnämnden och tillsynsmyndigheten, som granskar att reglerna för offentliga uppköp följs.',
    'Aktieägarna har nu att ta ställning till om de vill sälja eller sitta kvar och hoppas på ett högre bud.',
    'Enligt bedömare kan fler budgivare komma att visa intresse innan acceptfristen löper ut.',
  ],
  negativ: [
    'Nyheten tynger sentimentet och flera förvaltare uppges se över sina innehav.',
    'Marknaden reagerade snabbt och säljtrycket var tydligt redan under förmiddagen.',
    'Analytiker varnar för att effekterna kan sprida sig till fler branscher under kommande kvartal.',
  ],
  positiv: [
    'Beskedet togs emot väl och köparna dominerade handeln under dagen.',
    'Flera banker justerar nu upp sina prognoser och riktkurser.',
    'Det är en signal om att efterfrågan håller i sig trots en osäker omvärld.',
  ],
  neutral: [
    'Det är ännu för tidigt att säga vad beskedet betyder på längre sikt.',
    'Marknaden avvaktar fler besked innan den drar några slutsatser.',
    'Bedömare väntar sig att frågan kommer att diskuteras flitigt på årets bolagsstämmor.',
  ],
};
const QUOTES = [
  '”Det här är början på något större – marknaden har inte prisat in det ännu”',
  '”Den som köper när andra är rädda brukar få rätt till slut”',
  '”Räntan är gravitationen för alla tillgångspriser”',
  '”Vi bygger inte bara ett större bolag, utan ett starkare”',
  '”Kassan är kung när kreditmarknaden fryser”',
  '”En budstrid är aldrig över förrän acceptfristen löper ut”',
];

function toArticle(n: NewsItem, view: WorldView): Article {
  const company = n.companyId ? view.companies.find((c) => c.id === n.companyId) : undefined;
  const image = pickIllustration(n, company?.sector);
  const ctx = CONTEXT[n.tone];
  const body = [n.body, pick(ctx, n.title)];
  if (company) body.push(`${company.name} handlas till ${company.price.toFixed(2).replace('.', ',')} ${company.currency}, ${company.change1d >= 0 ? 'upp' : 'ned'} ${Math.abs(company.change1d * 100).toFixed(1).replace('.', ',')} procent idag.`);
  return { headline: n.title.toUpperCase(), body, image, companyId: n.companyId, tone: n.tone, ...(n.chainId ? { chainId: n.chainId } : {}), ...(n.person ? { person: n.person } : {}) };
}

/** Bygger Börspostens förstasida av de senaste nyheterna och marknadsläget. */
export function buildFrontPage(view: WorldView): FrontPage {
  const recent = view.news.slice(0, 30);
  // Kedjornas nyheter (historiska kriser) toppar tidningen de första dagarna.
  const score = (x: NewsItem) => PRIORITY[x.tone] - (/rapport (över|under) förväntan/i.test(x.title) ? 1.5 : 0) + (x.chainId && view.day - x.day <= 10 ? 3 : 0);
  const sorted = [...recent].sort((a, b) => score(b) - score(a) || b.day - a.day);
  const leadNews = sorted[0];
  const lead: Article = leadNews ? toArticle(leadNews, view) : {
    headline: 'LUGNT PÅ NORDENS BÖRSER', body: ['Handeln präglas av avvaktan inför kommande rapporter och räntebesked.', 'Investerare letar efter nästa stora affär.'], image: illustrationById('borsgolv'), tone: 'neutral',
  };
  if (leadNews) lead.subhead = leadNews.tone === 'regel' ? 'Raiders, budstrider och regler i fokus' : leadNews.tone === 'negativ' ? 'Oron sprider sig på marknaden' : leadNews.tone === 'positiv' ? 'Optimismen tar fäste' : 'Marknaden avvaktar';
  const rest = sorted.slice(1).filter((x) => x.title !== leadNews?.title);
  const columns = rest.slice(0, 3).map((x) => toArticle(x, view));
  while (columns.length < 3) columns.push({ headline: ['DAGENS MARKNAD', 'RÄNTORNA I FOKUS', 'BOLAGEN I SIKTET'][columns.length], body: ['Inga nya besked under dagen.'], image: illustrationById(['borsgolv', 'valvet', 'stad'][columns.length]), tone: 'neutral' });
  const idxChange = view.indexChange1d;
  const me = view.players.find((p) => p.isHuman);
  const market = [
    { label: 'Nordenindex', value: `${view.indexLevel.toFixed(0)}`, change: idxChange },
    { label: 'Styrränta SE', value: `${(view.macro.rates.SE * 100).toFixed(2).replace('.', ',')} %` },
    { label: 'EUR/SEK', value: view.macro.fx.EUR.toFixed(2).replace('.', ',') },
    { label: 'Olja', value: `${view.macro.oil.toFixed(1).replace('.', ',')} USD` },
    ...(me ? [{ label: me.name, value: `${(me.netWorthSEK / 1e6).toFixed(1).replace('.', ',')} Mkr` }] : []),
  ];
  const cityCountry = view.companies.find((c) => c.id === lead.companyId)?.country ?? 'SE';
  const CAP = { SE: 'STOCKHOLM', FI: 'HELSINGFORS', DK: 'KÖPENHAMN', NO: 'OSLO', IS: 'REYKJAVIK' } as const;
  void COUNTRY_NAMES;
  const chain = lead.chainId ? CHAIN_BY_ID.get(lead.chainId) : undefined;
  return {
    ...(chain ? { special: { title: chain.title, era: chain.era } } : {}),
    masthead: 'Börsposten', city: CAP[cityCountry], date: gameDate(view.day).toUpperCase(), price: chain ? 'EXTRA UPPLAGA' : 'PRIS 5 KR', weather: weatherFor(view.macro.sentiment),
    lead, columns, quote: pick(QUOTES, `${Math.floor(view.day / 21)}`), market,
  };
}

const GALLERY_FILL: Article[] = [
  { headline: 'STYRELSERNA RUSTAR FÖR NYA AFFÄRER', body: [], image: illustrationById('teamet'), tone: 'neutral' },
  { headline: 'BANKERNA VÄKTAR KAPITALET', body: [], image: illustrationById('valvet'), tone: 'neutral' },
  { headline: 'EKONOMIN RULLAR VIDARE – STATION FÖR STATION', body: [], image: illustrationById('taget'), tone: 'neutral' },
];
/** Bilder till bildläget: förstasidans artiklar med unika bilder, kompletterat med fotografierna. */
export function galleryItems(view: WorldView): Article[] {
  const fp = buildFrontPage(view);
  const out: Article[] = [];
  for (const a of [fp.lead, ...fp.columns]) if (!out.some((x) => x.image.id === a.image.id)) out.push(a);
  for (const a of GALLERY_FILL) if (out.length < 5 && !out.some((x) => x.image.id === a.image.id)) out.push(a);
  return out;
}
