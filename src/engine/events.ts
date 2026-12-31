import type { Country, NewsItem, SectorId, World } from './types';
import type { Rng } from './rng';
import raw from '../data/events.json';
import { RULES } from '../data/rules';
import { SECTOR_BY_ID } from '../data/sectors';
import { toTemplate } from '../mods/scenario';
import { ratePath } from './centralBank';

type Commodity = 'oil' | 'gold' | 'copper' | 'electricity';
export interface EventTemplate {
  id: string;
  scope: 'makro' | 'bransch' | 'bolag';
  kind: 'neutral' | 'positiv' | 'negativ' | 'skandal';
  weight: number;
  titleSv: string;
  bodySv: string;
  effect: { gdp?: number; rate?: number; sentiment?: number; sectorDemand?: number; revenueShock?: number; drift?: number; commodity?: Partial<Record<Commodity, number>> };
  sectors?: SectorId[];
  country?: Country;
  onlyIfControlledByPlayer?: boolean;
}

export const EVENT_TEMPLATES = raw as EventTemplate[];
/** Grundsannolikhet per börsdag för en händelse vid frekvens 1 (≈ 15 per år). */
const BASE_P = 0.06;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function pick<T extends { weight: number }>(xs: T[], rng: Rng): T {
  const total = xs.reduce((a, x) => a + x.weight, 0);
  let r = rng.next() * total;
  for (const x of xs) { r -= x.weight; if (r <= 0) return x; }
  return xs[xs.length - 1];
}

/** Slår eventuellt fram en händelse för dagen och tillämpar dess effekter. */
export function rollEvents(w: World, rng: Rng): { world: World; news: NewsItem[] } {
  const freq = w.config.eventFrequency;
  if (freq <= 0 || rng.next() >= Math.min(0.95, BASE_P * freq)) return { world: w, news: [] };
  const own = w.modFile?.events;
  const t = pick(own?.length ? [...EVENT_TEMPLATES, ...own.map(toTemplate)] : EVENT_TEMPLATES, rng);
  const humanIds = new Set(w.players.filter((p) => p.isHuman).map((p) => p.id));
  const tone = t.kind === 'skandal' ? 'negativ' : t.kind;
  const e = t.effect;
  let macro = w.macro;
  let companies = w.companies;
  let companyId: string | undefined;
  let centralBanks: World['centralBanks'];
  let text = { title: t.titleSv, body: t.bodySv };

  if (t.scope === 'bolag') {
    const eligible = w.companies.filter((c) => c.status === 'listed' && (!t.sectors || t.sectors.includes(c.sector)) &&
      (t.kind === 'skandal' || t.onlyIfControlledByPlayer ? c.controllerId !== null && humanIds.has(c.controllerId) : true));
    if (!eligible.length) return { world: w, news: [] };
    const c = eligible[Math.floor(rng.next() * eligible.length)];
    companyId = c.id;
    text = { title: t.titleSv.replaceAll('{bolag}', c.name), body: t.bodySv.replaceAll('{bolag}', c.name) };
    companies = w.companies.map((x) => (x.id === c.id ? {
      ...x,
      ttmRevenue: x.ttmRevenue * (1 + (e.revenueShock ?? 0)),
      ttmEbit: x.ttmEbit + x.ttmRevenue * (e.revenueShock ?? 0) * 0.4,
      newsDrift: x.newsDrift + (e.drift ?? 0) + (e.revenueShock ?? 0),
    } : x));
  } else {
    macro = structuredClone(w.macro);
    const countries = (t.country ? [t.country] : (Object.keys(macro.perCountry) as Country[]));
    // v6: styrräntan ändras bara på beslutsdagar; händelsen blir en signal som flyttar skuggräntan och räntebanan.
    const signal = !!e.rate && !!w.centralBanks;
    for (const cc of countries) {
      if (e.gdp) macro.perCountry[cc].gdpGrowth = clamp(macro.perCountry[cc].gdpGrowth + e.gdp, -0.08, 0.08);
      if (e.rate && !signal) macro.perCountry[cc].policyRate = clamp(macro.perCountry[cc].policyRate + e.rate, -0.01, 0.12);
    }
    if (signal) {
      centralBanks = w.centralBanks!.map((b) => {
        if (!countries.includes(b.country)) return b;
        const shadowRate = clamp(b.shadowRate + e.rate!, -0.01, 0.12);
        return { ...b, shadowRate, path: ratePath({ shadowRate }, macro.perCountry[b.country].policyRate) };
      });
    }
    if (e.sentiment) macro.sentiment = clamp(macro.sentiment + e.sentiment, -1, 1);
    if (e.commodity) for (const [k, v] of Object.entries(e.commodity)) macro.commodities[k as Commodity] *= 1 + (v as number);
    if (e.sectorDemand) for (const s of (t.sectors ?? (Object.keys(macro.sectorDemand) as SectorId[]))) macro.sectorDemand[s] = clamp(macro.sectorDemand[s] + e.sectorDemand, 0.5, 1.6);
    const cb = t.country ? RULES[t.country].centralbank : '';
    const br = t.sectors ? t.sectors.map((s) => SECTOR_BY_ID[s].namn).join(', ') : '';
    text = { title: t.titleSv.replaceAll('{centralbank}', cb).replaceAll('{bransch}', br), body: t.bodySv.replaceAll('{centralbank}', cb).replaceAll('{bransch}', br) };
    if (signal) {
      const dir = e.rate! > 0 ? 'högre' : 'lägre';
      text = { title: text.title.replace(/(höjer|sänker) styrräntan/, `signalerar en ${dir} styrränta`), body: `Centralbanken antyder en ${dir} styrränta vid kommande beslut. Räntebanan har justerats och marknaden prisar in förändringen.` };
    }
  }
  const item: NewsItem = { day: w.day, title: text.title, body: text.body, companyId, sector: t.sectors?.[0], tone, event: t.id };
  return { world: { ...w, macro, companies, ...(centralBanks ? { centralBanks } : {}) }, news: [item] };
}
