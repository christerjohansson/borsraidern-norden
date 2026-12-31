/** Moddar version 2: egna händelser och scenarier. Allt är data med fasta gränser; ingenting körs som kod. */
import type { Country, SectorId } from '../engine/types';
import type { EventTemplate } from '../engine/events';
import type { ChainEffect } from '../engine/chains';
import { SECTOR_BY_ID } from '../data/sectors';

export const MAX_MOD_EVENTS = 60;
export const MAX_SCENARIO_STEPS = 60;
/** En egen händelse som den står i filen. Motorn gör om den till sin egen form när den används. */
export type ModEvent = Omit<EventTemplate, 'titleSv' | 'bodySv' | 'onlyIfControlledByPlayer'> & { title: string; body: string };
export const toTemplate = ({ title, body, ...e }: ModEvent): EventTemplate => ({ ...e, titleSv: title, bodySv: body });
export interface ScenarioStep { day: number; title: string; body: string; tone: 'neutral' | 'positiv' | 'negativ'; effect?: ChainEffect }
export type ScenarioGoal = { kind: 'index' } | { kind: 'formogenhet'; valueSEK: number } | { kind: 'kontroll'; companyId: string };
export interface Scenario {
  title: string; intro: string; days: number; startCapitalSEK: number; aiCount: 0 | 1 | 2 | 3 | 4 | 5 | 6; eventFrequency: number;
  goal: ScenarioGoal; start?: ChainEffect; steps: ScenarioStep[]; lesson?: string;
}

const COUNTRIES = ['SE', 'FI', 'DK', 'NO', 'IS'];
const COMMODITIES = ['oil', 'gold', 'copper', 'electricity'];
const ID_RE = /^mod-[a-z0-9-]{1,40}$/;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const sector = (v: unknown): v is SectorId => typeof v === 'string' && Object.hasOwn(SECTOR_BY_ID, v);

/** Läser ut kända talfält inom sina gränser. Okända fält tas bort, felaktiga värden rapporteras. */
function numbers(o: Obj, limits: Record<string, [number, number]>, bad: (m: string) => void, where: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, [lo, hi]] of Object.entries(limits)) {
    if (o[k] === undefined) continue;
    if (!num(o[k], lo, hi)) bad(`${where}.${k} måste vara ett tal mellan ${String(lo).replace('.', ',')} och ${String(hi).replace('.', ',')}.`);
    else out[k] = o[k] as number;
  }
  return out;
}

function validateEffect(x: unknown, bad: (m: string) => void, companies: Set<string>, where = 'effect'): ChainEffect | undefined {
  if (x === undefined) return undefined;
  if (!isObj(x)) { bad(`${where} måste vara ett objekt.`); return undefined; }
  const out: ChainEffect = numbers(x, { gdp: [-0.08, 0.08], rate: [-0.05, 0.05], sentiment: [-1, 1] }, bad, where);
  if (x.sectors !== undefined) {
    if (!isObj(x.sectors)) bad(`${where}.sectors måste vara ett objekt.`);
    else {
      out.sectors = {};
      for (const [k, v] of Object.entries(x.sectors)) {
        if (!sector(k) || !isObj(v) || !num(v.price, 0.2, 3)) bad(`${where}.sectors: "${k.slice(0, 30)}" måste vara en känd bransch med price mellan 0,2 och 3.`);
        else out.sectors[k] = { price: v.price };
      }
    }
  }
  if (x.companies !== undefined) {
    if (!isObj(x.companies)) bad(`${where}.companies måste vara ett objekt.`);
    else {
      out.companies = {};
      for (const [k, v] of Object.entries(x.companies)) {
        if (!companies.has(k) || !isObj(v)) { bad(`${where}.companies: bolaget "${k.slice(0, 50)}" finns inte.`); continue; }
        out.companies[k] = numbers(v, { price: [0.05, 5], drift: [-1, 1], revenue: [-0.9, 2], debt: [-0.5, 2] }, bad, `${where}.companies.${k}`);
      }
    }
  }
  return out;
}

export function validateEvents(list: unknown, errors: string[]): ModEvent[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) { errors.push('Fältet events måste vara en lista.'); return []; }
  if (list.length > MAX_MOD_EVENTS) { errors.push(`En modd får innehålla högst ${MAX_MOD_EVENTS} händelser (filen har ${list.length}).`); return []; }
  const seen = new Set<string>();
  const out: ModEvent[] = [];
  list.forEach((raw, i) => {
    const e = isObj(raw) ? raw : {};
    const bad = (m: string) => errors.push(`Händelse ${i + 1}${str(e.title, 120) ? ` (${e.title})` : ''}: ${m}`);
    const before = errors.length;
    if (typeof e.id !== 'string' || !ID_RE.test(e.id) || seen.has(e.id)) bad('id måste vara unikt, börja med "mod-" och bara innehålla a–z, 0–9 och bindestreck.');
    else seen.add(e.id);
    if (!['makro', 'bransch', 'bolag'].includes(e.scope as string)) bad('scope måste vara makro, bransch eller bolag.');
    if (!['neutral', 'positiv', 'negativ'].includes(e.kind as string)) bad('kind måste vara neutral, positiv eller negativ.');
    if (!num(e.weight, 0.1, 10)) bad('weight måste vara ett tal mellan 0,1 och 10.');
    if (!str(e.title, 120)) bad('title måste vara 1–120 tecken.');
    if (!str(e.body, 500)) bad('body måste vara 1–500 tecken.');
    if (e.country !== undefined && !COUNTRIES.includes(e.country as string)) bad('country måste vara SE, FI, DK, NO eller IS.');
    if (e.sectors !== undefined && !(Array.isArray(e.sectors) && e.sectors.length >= 1 && e.sectors.length <= 10 && e.sectors.every(sector))) bad('sectors måste vara 1–10 kända branscher.');
    if (e.scope === 'bransch' && !Array.isArray(e.sectors)) bad('en branschhändelse behöver sectors.');
    let effect: EventTemplate['effect'] = {};
    if (!isObj(e.effect)) bad('effect måste vara ett objekt.');
    else {
      effect = numbers(e.effect, e.scope === 'bolag' ? { revenueShock: [-0.5, 0.5], drift: [-0.5, 0.5] } : { gdp: [-0.05, 0.05], rate: [-0.02, 0.02], sentiment: [-0.5, 0.5], sectorDemand: [-0.4, 0.4] }, bad, 'effect');
      if (e.scope !== 'bolag' && e.effect.commodity !== undefined) {
        if (!isObj(e.effect.commodity) || Object.entries(e.effect.commodity).some(([k, v]) => !COMMODITIES.includes(k) || !num(v, -0.5, 1))) bad('effect.commodity får innehålla oil, gold, copper och electricity med tal mellan −0,5 och 1.');
        else effect.commodity = { ...e.effect.commodity };
      }
      if (![...Object.values(effect), ...Object.values(effect.commodity ?? {})].some((v) => typeof v === 'number' && v !== 0)) bad('effect måste ändra något.');
    }
    if (errors.length > before) return;
    out.push({
      id: e.id as string, scope: e.scope as EventTemplate['scope'], kind: e.kind as EventTemplate['kind'], weight: e.weight as number, title: (e.title as string).trim(), body: (e.body as string).trim(), effect,
      ...(e.sectors ? { sectors: [...(e.sectors as SectorId[])] } : {}), ...(e.country ? { country: e.country as Country } : {}),
    });
  });
  return out;
}

export function validateScenario(x: unknown, errors: string[], companies: Set<string>): Scenario | undefined {
  if (x === undefined) return undefined;
  if (!isObj(x)) { errors.push('Fältet scenario måste vara ett objekt.'); return undefined; }
  const bad = (m: string) => errors.push(`Scenario: ${m}`);
  const before = errors.length;
  if (!str(x.title, 60)) bad('title måste vara 1–60 tecken.');
  if (!str(x.intro, 800)) bad('intro måste vara 1–800 tecken.');
  if (!num(x.days, 21, 1260) || !Number.isInteger(x.days)) bad('days måste vara ett heltal mellan 21 och 1 260 börsdagar.');
  if (!num(x.startCapitalSEK, 10_000, 100e9)) bad('startCapitalSEK måste vara mellan 10 000 kr och 100 miljarder kr.');
  if (!num(x.aiCount, 0, 6) || !Number.isInteger(x.aiCount)) bad('aiCount måste vara ett heltal mellan 0 och 6.');
  if (!num(x.eventFrequency, 0, 2)) bad('eventFrequency måste vara mellan 0 och 2.');
  if (x.lesson !== undefined && !str(x.lesson, 500)) bad('lesson får vara högst 500 tecken.');
  let goal: ScenarioGoal = { kind: 'index' };
  const gl = x.goal;
  if (!isObj(gl)) bad('goal saknas.');
  else if (gl.kind === 'formogenhet') { if (num(gl.valueSEK, 10_000, 1e13)) goal = { kind: 'formogenhet', valueSEK: gl.valueSEK }; else bad('goal.valueSEK måste vara mellan 10 000 kr och 10 000 miljarder kr.'); if (num(gl.valueSEK, 10_000, 1e13) && num(x.startCapitalSEK, 10_000, 100e9) && gl.valueSEK <= x.startCapitalSEK) bad('goal.valueSEK måste vara högre än startCapitalSEK.'); }
  else if (gl.kind === 'kontroll') { if (typeof gl.companyId === 'string' && companies.has(gl.companyId)) goal = { kind: 'kontroll', companyId: gl.companyId }; else bad('goal.companyId är inget känt bolag.'); }
  else if (gl.kind !== 'index') bad('goal.kind måste vara index, formogenhet eller kontroll.');
  const start = validateEffect(x.start, bad, companies, 'start');
  const steps: ScenarioStep[] = [];
  if (!Array.isArray(x.steps) || x.steps.length > MAX_SCENARIO_STEPS) bad(`steps måste vara en lista med högst ${MAX_SCENARIO_STEPS} steg.`);
  else x.steps.forEach((raw, i) => {
    const s = isObj(raw) ? raw : {};
    const sb = (m: string) => bad(`steg ${i + 1}: ${m}`);
    const n = errors.length;
    if (!num(s.day, 1, num(x.days, 21, 1260) ? x.days : 1260) || !Number.isInteger(s.day)) sb('day måste vara en börsdag inom scenariot.');
    if (!str(s.title, 120)) sb('title måste vara 1–120 tecken.');
    if (!str(s.body, 800)) sb('body måste vara 1–800 tecken.');
    if (!['neutral', 'positiv', 'negativ'].includes(s.tone as string)) sb('tone måste vara neutral, positiv eller negativ.');
    const effect = validateEffect(s.effect, sb, companies);
    if (errors.length === n) steps.push({ day: s.day as number, title: (s.title as string).trim(), body: (s.body as string).trim(), tone: s.tone as ScenarioStep['tone'], ...(effect ? { effect } : {}) });
  });
  if (errors.length > before) return undefined;
  steps.sort((a, b) => a.day - b.day);
  return {
    title: (x.title as string).trim(), intro: (x.intro as string).trim(), days: x.days as number, startCapitalSEK: x.startCapitalSEK as number, aiCount: x.aiCount as Scenario['aiCount'], eventFrequency: x.eventFrequency as number,
    goal, ...(start ? { start } : {}), steps, ...(x.lesson ? { lesson: (x.lesson as string).trim() } : {}),
  };
}
