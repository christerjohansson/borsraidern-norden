/** Moddar med egna bolag: format, kontroll och kontrollsumma. En modd är bara data och kör aldrig kod. */
import type { CompanySeed, Country, Currency, ListName, SectorId, ShareClass } from '../engine/types';
import { SECTOR_BY_ID } from '../data/sectors';
import { ALL_COMPANIES } from '../data/companies';
import { SECTORS } from '../data/sectors';
import { AI_STYLES, type Persona } from '../data/personas';
import type { AiStyle } from '../engine/types';
import type { EventTemplate } from '../engine/events';
import { validateEvents, validateScenario, type Scenario } from './scenario';

export const MAX_MOD_BYTES = 1_048_576;
export const MAX_MOD_COMPANIES = 200;
export const MAX_MOD_PERSONAS = 12;

export interface ModFile {
  format: 'maktspelet-modd';
  /** 2 krävs för egna händelser och scenarier. */
  version: 1 | 2;
  name: string;
  author?: string;
  description?: string;
  companies: CompanySeed[];
  /** v0.13: egna motspelare. De läggs först bland motspelarna. */
  personas?: Persona[];
  /** v0.15: egna händelser som blandas med spelets. */
  events?: EventTemplate[];
  /** v0.15: ett eget scenario med mål och steg. */
  scenario?: Scenario;
}

const CURRENCY_OF: Record<Country, Currency> = { SE: 'SEK', FI: 'EUR', DK: 'DKK', NO: 'NOK', IS: 'ISK' };
/** Ungefärlig kurs mot SEK, bara för att pröva rimliga storlekar. */
const SEK_PER: Record<Currency, number> = { SEK: 1, EUR: 11, DKK: 1.475, NOK: 0.95, ISK: 0.078 };
const LISTS: ListName[] = ['Large', 'Mid', 'Small', 'FirstNorth', 'Growth'];
const REAL_IDS = new Set(ALL_COMPANIES.map((c) => c.id));
const ID_RE = /^mod-[a-z0-9-]{1,40}$/;
const TICKER_RE = /^[A-ZÅÄÖ0-9 .-]{1,10}$/;

const str = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Kontrollerar en modd. Returnerar en rensad kopia (bara kända fält) eller en lista med fel på svenska. */
export function validateMod(x: unknown): { mod: ModFile; warnings: string[] } | { errors: string[] } {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { errors: ['Filen är inte ett JSON-objekt.'] };
  const o = x as Record<string, unknown>;
  if (o.format !== 'maktspelet-modd') return { errors: ['Fel format: fältet format ska vara "maktspelet-modd".'] };
  if (o.version !== 1 && o.version !== 2) return { errors: ['Fel version: den här versionen av spelet läser moddar med version 1 och 2.'] };
  if (o.version === 1 && (o.events !== undefined || o.scenario !== undefined)) return { errors: ['Egna händelser och scenarier kräver "version": 2.'] };
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!str(o.name, 60)) errors.push('Modden måste ha ett namn (högst 60 tecken).');
  if (o.author !== undefined && !str(o.author, 60)) errors.push('Fältet author får vara högst 60 tecken.');
  if (o.description !== undefined && !(typeof o.description === 'string' && o.description.length <= 500)) errors.push('Fältet description får vara högst 500 tecken.');
  const hasPersonas = Array.isArray(o.personas) && o.personas.length > 0;
  if (o.personas !== undefined && !Array.isArray(o.personas)) return { errors: [...errors, 'Fältet personas måste vara en lista.'] };
  if (hasPersonas && (o.personas as unknown[]).length > MAX_MOD_PERSONAS) return { errors: [`En modd får innehålla högst ${MAX_MOD_PERSONAS} motspelare (filen har ${(o.personas as unknown[]).length}).`] };
  const hasMore = hasPersonas || (Array.isArray(o.events) && o.events.length > 0) || o.scenario !== undefined;
  const list = o.companies === undefined && hasMore ? [] : o.companies;
  if (!Array.isArray(list) || (list.length === 0 && !hasMore)) return { errors: [...errors, 'Modden måste innehålla minst ett bolag i listan companies, en motspelare i listan personas, en händelse i listan events eller ett scenario.'] };
  if (list.length > MAX_MOD_COMPANIES) return { errors: [`En modd får innehålla högst ${MAX_MOD_COMPANIES} bolag (filen har ${list.length}).`] };

  const seen = new Set<string>();
  const companies: CompanySeed[] = [];
  list.forEach((raw, i) => {
    const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const who = `Bolag ${i + 1}${typeof c.name === 'string' ? ` (${c.name.slice(0, 60)})` : ''}`;
    const bad = (msg: string) => errors.push(`${who}: ${msg}`);
    const before = errors.length;
    if (typeof c.id !== 'string' || !ID_RE.test(c.id)) bad('id måste börja med "mod-" och bara innehålla a–z, 0–9 och bindestreck.');
    else if (REAL_IDS.has(c.id)) bad(`id ${c.id} krockar med ett riktigt bolag.`);
    else if (seen.has(c.id)) bad(`id ${c.id} är en dubblett.`);
    else seen.add(c.id);
    if (!str(c.name, 60)) bad('namn saknas eller är längre än 60 tecken.');
    if (typeof c.ticker !== 'string' || !TICKER_RE.test(c.ticker)) bad('ticker ska vara 1–10 tecken: versaler, siffror, mellanslag, punkt eller bindestreck.');
    const country = c.country as Country;
    // Bara egna nycklar och strängar: "constructor", "__proto__" eller ["SE"] godtas inte.
    if (typeof country !== 'string' || !Object.hasOwn(CURRENCY_OF, country)) bad('land måste vara SE, FI, DK, NO eller IS.');
    else if (typeof c.currency !== 'string' || c.currency !== CURRENCY_OF[country]) bad(`valuta måste vara ${CURRENCY_OF[country]} för ${country}.`);
    if (typeof c.list !== 'string' || !LISTS.includes(c.list as ListName)) bad('lista måste vara Large, Mid, Small, FirstNorth eller Growth.');
    if (!(typeof c.sector === 'string' && Object.hasOwn(SECTOR_BY_ID, c.sector))) bad(`bransch "${String(c.sector).slice(0, 30)}" är okänd.`);
    const fx = typeof c.currency === 'string' && Object.hasOwn(SEK_PER, c.currency) ? SEK_PER[c.currency as Currency] : 1;
    const mcap = c.marketCap;
    if (!num(mcap) || mcap * fx < 1e7 || mcap * fx > 5e12) bad('börsvärde måste vara ett tal mellan 10 miljoner och 5 000 miljarder kronor.');
    const mc = num(mcap) && mcap > 0 ? mcap : 1;
    if (!num(c.revenue) || c.revenue <= 0 || c.revenue > mc * 50) bad('omsättning måste vara positiv och högst 50 gånger börsvärdet.');
    if (!num(c.ebit) || (num(c.revenue) && Math.abs(c.ebit) > c.revenue)) bad('rörelseresultat måste vara ett tal som inte är större än omsättningen.');
    if (!num(c.netDebt) || c.netDebt < -mc || c.netDebt > mc * 10) bad('nettoskuld måste ligga mellan minus börsvärdet och tio gånger börsvärdet.');
    const sc = c.shareClasses;
    let classes: ShareClass[] = [];
    if (!Array.isArray(sc) || sc.length < 1 || sc.length > 3) bad('aktieslag: 1–3 aktieslag krävs.');
    else {
      const names = new Set<string>();
      for (const s0 of sc) {
        const s = (s0 && typeof s0 === 'object' ? s0 : {}) as Record<string, unknown>;
        if (!str(s.cls, 10) || names.has(s.cls as string)) bad('aktieslag: varje aktieslag behöver ett unikt namn (högst 10 tecken).');
        else names.add(s.cls as string);
        if (!num(s.shares) || !Number.isInteger(s.shares) || s.shares < 1e5 || s.shares > 1e11) bad('aktieslag: antal aktier måste vara ett heltal mellan 100 000 och 100 miljarder.');
        if (!num(s.votesPerShare) || !Number.isInteger(s.votesPerShare) || s.votesPerShare < 1 || s.votesPerShare > 10) bad('aktieslag: röster per aktie måste vara ett heltal mellan 1 och 10.');
        if (typeof s.listed !== 'boolean') bad('aktieslag: listed måste vara true eller false.');
      }
      classes = (sc as Record<string, unknown>[]).map((s) => ({ cls: String(s.cls), shares: Number(s.shares), votesPerShare: Number(s.votesPerShare), listed: s.listed === true }));
      if (!classes.some((s) => s.listed)) bad('aktieslag: minst ett aktieslag måste vara noterat.');
    }
    const shares = classes.reduce((s, k) => s + (Number.isFinite(k.shares) ? k.shares : 0), 0) || 1;
    if (!num(c.dividendPerShare) || c.dividendPerShare < 0 || c.dividendPerShare > (mc / shares) * 0.3) bad('utdelning per aktie måste vara mellan 0 och 30 % av aktiekursen.');
    if (errors.length > before) return;
    if (num(c.ebit) && c.ebit < 0) warnings.push(`${who}: går med förlust från start.`);
    companies.push({
      id: c.id as string, name: (c.name as string).trim(), ticker: c.ticker as string, country, list: c.list as ListName, sector: c.sector as SectorId,
      currency: c.currency as Currency, shareClasses: classes, marketCap: mcap as number, revenue: c.revenue as number, ebit: c.ebit as number,
      netDebt: c.netDebt as number, dividendPerShare: c.dividendPerShare as number, dataQuality: 'fiktiv', fictional: true,
    });
  });
  const personas = hasPersonas ? validatePersonas(o.personas as unknown[], errors) : [];
  const events = validateEvents(o.events, errors);
  const scenario = validateScenario(o.scenario, errors, new Set([...REAL_IDS, ...companies.map((c) => c.id)]));
  if (errors.length) return { errors };
  return {
    mod: {
      format: 'maktspelet-modd', version: o.version, name: (o.name as string).trim(),
      ...(typeof o.author === 'string' ? { author: o.author } : {}), ...(typeof o.description === 'string' ? { description: o.description } : {}),
      companies,
      ...(personas.length ? { personas } : {}),
      ...(events.length ? { events } : {}),
      ...(scenario ? { scenario } : {}),
    },
    warnings,
  };
}

/** JSON med sorterade nycklar, så att samma innehåll alltid ger samma text. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function fnv1a(s: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
/** Kontrollsumma: 40 bitar som åtta tecken Crockford base32. */
export function hash40(s: string): string {
  const a = fnv1a(s, 0x811c9dc5), b = fnv1a(s, 0x01234567) & 0xff;
  let out = '';
  let v = BigInt(a) * 256n + BigInt(b);
  for (let i = 0; i < 8; i++) { out = B32[Number(v & 31n)] + out; v >>= 5n; }
  return out;
}
export const modHash = (mod: ModFile) => hash40(canonicalJson(mod));

const SECTOR_IDS = new Set(SECTORS.map((x) => x.id));
const COUNTRY_IDS: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];

/** Kontrollerar moddens motspelare och ger dem id:n mod-person-1, mod-person-2 och så vidare. */
function validatePersonas(list: unknown[], errors: string[]): Persona[] {
  const out: Persona[] = [];
  list.forEach((raw, i) => {
    const who = `Motspelare ${i + 1}`;
    if (!raw || typeof raw !== 'object') { errors.push(`${who}: måste vara ett objekt.`); return; }
    const p = raw as Record<string, unknown>;
    const before = errors.length;
    const bad = (m: string) => errors.push(`${who}${typeof p.name === 'string' && p.name.trim() ? ` (${p.name.trim()})` : ''}: ${m}`);
    if (!str(p.name, 40)) bad('namn måste vara 1–40 tecken.');
    if (!COUNTRY_IDS.includes(p.country as Country)) bad('land måste vara SE, FI, DK, NO eller IS.');
    if (!AI_STYLES.includes(p.style as AiStyle)) bad(`stil måste vara en av: ${AI_STYLES.join(', ')}.`);
    if (typeof p.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(p.color)) bad('färg måste skrivas som #rrggbb.');
    if (!num(p.risk) || p.risk < 0 || p.risk > 1) bad('riskvilja (risk) måste vara mellan 0 och 1.');
    if (!num(p.ethics) || p.ethics < -1 || p.ethics > 1) bad('etik (ethics) måste vara mellan −1 och 1.');
    if (!Array.isArray(p.sectors) || p.sectors.length > 5 || p.sectors.some((x) => !SECTOR_IDS.has(x as SectorId))) bad('branscher (sectors) måste vara högst fem kända bransch-id.');
    if (!str(p.trait, 80)) bad('kännetecken (trait) måste vara 1–80 tecken.');
    if (!str(p.quote, 140)) bad('citat (quote) måste vara 1–140 tecken.');
    if (errors.length > before) return;
    const name = (p.name as string).trim();
    out.push({ id: `mod-person-${i + 1}`, name, person: name, country: p.country as Country, style: p.style as AiStyle, color: p.color as string, risk: p.risk as number, ethics: p.ethics as number, sectors: p.sectors as SectorId[], trait: (p.trait as string).trim(), quote: (p.quote as string).trim() });
  });
  return out;
}
