/** Historiska händelsekedjor: nordiska kriser som spelas ut i flera steg i fritt spel och drabbar påhittade bolag. */
import type { ChainState, CompanyState, Country, NewsItem, SectorId, World } from './types';
import raw from '../data/chains.json';
import { createRng } from './rng';
import { shiftPrice } from './priceShock';
import { totalShares } from './company';
import { makeChainDilemma } from './capital/ethics';
import { HUMAN_ID, humans, isMultiplayer } from './humans';
import { netWorthSEK } from './world';
import { endChain } from './learning';

export interface ChainCompanyEffect { price?: number; drift?: number; revenue?: number; debt?: number }
export interface ChainEffect {
  gdp?: number; rate?: number; sentiment?: number;
  sectors?: Partial<Record<SectorId, { price?: number }>>;
  companies?: Record<string, ChainCompanyEffect>;
}
export interface ChainStep { offset: number; title: string; body: string; tone: NewsItem['tone']; image?: string; frontpage?: boolean; effect?: ChainEffect; dilemma?: 'publicera' }
export interface ChainDef { id: string; title: string; era: string; probPerYear: number; minDay: number; companies: string[]; steps: ChainStep[]; questions: string[]; lesson: string }

export const CHAINS = raw as ChainDef[];
export const CHAIN_BY_ID = new Map(CHAINS.map((c) => [c.id, c]));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const patch = (w: World, id: string, f: (c: CompanyState) => CompanyState): World => ({ ...w, companies: w.companies.map((c) => (c.id === id ? f(c) : c)) });

export function applyEffect(w0: World, e: ChainEffect | undefined): World {
  if (!e) return w0;
  let w = w0;
  if (e.gdp || e.rate || e.sentiment) {
    const macro = structuredClone(w.macro);
    for (const cc of Object.keys(macro.perCountry) as Country[]) {
      if (e.gdp) macro.perCountry[cc].gdpGrowth = clamp(macro.perCountry[cc].gdpGrowth + e.gdp, -0.08, 0.08);
      if (e.rate) macro.perCountry[cc].policyRate = clamp(macro.perCountry[cc].policyRate + e.rate, -0.01, 0.12);
    }
    if (e.sentiment) macro.sentiment = clamp(macro.sentiment + e.sentiment, -1, 1);
    // Ett räntelyft i en kedja räknas som ett extra räntebesked: skuggräntan följer med.
    const cbs = e.rate && w.centralBanks
      ? w.centralBanks.map((b) => {
        const old = w.macro.perCountry[b.country].policyRate, now = macro.perCountry[b.country].policyRate;
        // Banan flyttas med, annars räknas lyftet som en överraskning igen vid nästa beslut.
        return { ...b, shadowRate: clamp(b.shadowRate + (now - old), -0.01, 0.12), path: b.path.map((p) => clamp(p + (now - old), -0.01, 0.12)), lastDecision: { day: w.day, rate: now, expected: old, surprise: now - old } };
      })
      : w.centralBanks;
    w = { ...w, macro, ...(cbs ? { centralBanks: cbs } : {}) };
  }
  for (const [sector, fx] of Object.entries(e.sectors ?? {})) {
    if (!fx?.price) continue;
    for (const c of w.companies) if (c.sector === sector && c.status === 'listed' && !c.fictional) w = shiftPrice(w, c.id, c.price * fx.price);
  }
  for (const [id, fx] of Object.entries(e.companies ?? {})) {
    const c = w.companies.find((x) => x.id === id);
    // Bolag som avnoterats, köpts upp eller gått i konkurs hoppas över.
    if (!c || c.status !== 'listed') continue;
    if (fx.price) w = shiftPrice(w, id, Math.max(0.01, c.price * fx.price));
    if (fx.drift || fx.revenue || fx.debt) {
      w = patch(w, id, (x) => {
        const debt = Math.max(0, x.debt + (fx.debt ?? 0) * totalShares(x) * x.price);
        return {
          ...x,
          newsDrift: x.newsDrift + (fx.drift ?? 0),
          ttmRevenue: x.ttmRevenue * (1 + (fx.revenue ?? 0)),
          ttmEbit: x.ttmEbit + x.ttmRevenue * (fx.revenue ?? 0) * 0.4,
          // Eget kapital ändras lika mycket som skulden faktiskt ändras.
          debt, equity: x.equity - (debt - x.debt),
        };
      });
    }
  }
  return w;
}

function runStep(w0: World, def: ChainDef, step: ChainStep): World {
  let w = applyEffect(w0, step.effect);
  const companyId = Object.keys(step.effect?.companies ?? {})[0] ?? def.companies[0];
  const item: NewsItem = { day: w.day, title: step.title, body: step.body, tone: step.tone, chainId: def.id, ...(step.image ? { image: step.image } : {}), ...(companyId ? { companyId } : {}) };
  w = { ...w, news: [...w.news, item].slice(-500) };
  if (step.dilemma) w = makeChainDilemma(w, step.dilemma, def.companies[0]);
  return w;
}

/** Startar en kedja idag och kör de steg som infaller direkt. */
export function startChain(w: World, id: string): World {
  const def = CHAIN_BY_ID.get(id);
  if (!def || (w.chains ?? []).some((c) => c.id === id)) return w;
  const hs = humans(w);
  const st: ChainState = {
    id, startDay: w.day, step: 0, done: false, indexStart: w.indexHistory[w.indexHistory.length - 1] ?? 1, worthStart: netWorthSEK(w, HUMAN_ID),
    ...(isMultiplayer(w) ? { worthStartBy: Object.fromEntries(hs.map((h) => [h.id, netWorthSEK(w, h.id)])) } : {}),
  };
  return advance({ ...w, chains: [...(w.chains ?? []), st] });
}

function advance(w0: World): World {
  let w = w0;
  for (const st of w0.chains ?? []) {
    if (st.done) continue;
    const def = CHAIN_BY_ID.get(st.id);
    if (!def) continue;
    let step = st.step;
    while (step < def.steps.length && st.startDay + def.steps[step].offset <= w.day) w = runStep(w, def, def.steps[step++]);
    const done = step >= def.steps.length;
    const next: ChainState = { ...st, step, done };
    w = { ...w, chains: (w.chains ?? []).map((c) => (c.id === st.id ? next : c)) };
    if (done) w = endChain(w, next, def);
  }
  return w;
}

/** Dagligt steg: kör förfallna steg och slår eventuellt fram en ny kedja (egen slumpström, högst en aktiv). */
export function stepChains(w0: World): World {
  let w = advance(w0);
  const chains = w.chains ?? [];
  // I kampanjen kommer bara kapitlets egen kris, och i ett scenario bara moddens steg.
  if (chains.some((c) => !c.done) || w.config.eventFrequency <= 0 || w.config.campaign || w.config.scenario) return w;
  const used = new Set(chains.map((c) => c.id));
  const eligible = CHAINS.filter((d) => !used.has(d.id) && w.day >= d.minDay);
  if (!eligible.length) return w;
  const rng = createRng((w.day * 40503 + w.config.seed * 977 + 11) >>> 0);
  const total = eligible.reduce((s, d) => s + d.probPerYear, 0);
  if (rng.next() >= (total * Math.min(2, w.config.eventFrequency)) / 252) return w;
  let r = rng.next() * total;
  const pick = eligible.find((d) => (r -= d.probPerYear) <= 0) ?? eligible[eligible.length - 1];
  w = startChain(w, pick.id);
  return w;
}
