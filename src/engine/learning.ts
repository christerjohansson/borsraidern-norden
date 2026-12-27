/** Lärande: affärslogg, beteendemått, reflektion efter kedjor, begrepp när de behövs, prestationer och utmaningar. */
import type { ChainState, Reflection, TradeLog, World } from './types';
import type { ChainDef } from './chains';
import { netWorthSEK } from './world';
import { CONCEPT_BY_ID } from '../data/concepts';
import { ultimateOwner, controllersOf } from './group';
import { holdingsFromAccounts, capitalShare } from './ownership';
import { toSEK } from './money';
import { shiftPrice } from './priceShock';

const HUMAN = 'p';
const MAX_LOG = 2000;
const lastIndex = (w: World) => w.indexHistory[w.indexHistory.length - 1] ?? 1;

/** När en kedja är slut skapas en reflektion: egen avkastning mot index under perioden och frågor att fundera på. */
export function endChain(w: World, st: ChainState, def: ChainDef): World {
  if (!w.players.some((p) => p.id === HUMAN)) return w;
  const worth = netWorthSEK(w, HUMAN);
  const r: Reflection = {
    id: `ref-${w.nextId}`, chainId: def.id, title: def.title, startDay: st.startDay, endDay: w.day,
    me: st.worthStart > 0 ? worth / st.worthStart - 1 : 0,
    index: st.indexStart > 0 ? lastIndex(w) / st.indexStart - 1 : 0,
    trades: (w.humanTrades ?? []).filter((t) => t.day >= st.startDay).length,
    questions: def.questions, lesson: def.lesson,
  };
  return { ...w, nextId: w.nextId + 1, reflections: [...(w.reflections ?? []), r] };
}

/** Sparar spelarens svar på en reflektion. */
export function reflect(w: World, id: string, answers: string[]): { world: World; error?: string } {
  const r = (w.reflections ?? []).find((x) => x.id === id);
  if (!r) return { world: w, error: 'Reflektionen finns inte.' };
  const clean = answers.slice(0, r.questions.length).map((s) => String(s ?? '').slice(0, 1000));
  return { world: { ...w, reflections: (w.reflections ?? []).map((x) => (x.id === id ? { ...x, answers: clean } : x)) } };
}

/** Loggar en mänsklig affär med kursutvecklingen de senaste 20 dagarna (för flockbeteende). */
export function logTrade(w: World, companyId: string, qty: number, price: number, avgCost: number): World {
  const c = w.companies.find((x) => x.id === companyId);
  const h = c?.history ?? [];
  const ref = h.length > 21 ? h[h.length - 21] : undefined;
  const t: TradeLog = { day: w.day, companyId, qty, price, avgCost, ...(ref && ref > 0 ? { chg20: price / ref - 1 } : {}) };
  const log = [...(w.humanTrades ?? []), t];
  return { ...w, humanTrades: log.length > MAX_LOG ? log.slice(log.length - MAX_LOG) : log };
}

export interface Behaviour {
  trades: number; buys: number; sells: number;
  /** Andel realiserade vinster respektive förluster (Odean). Dispositionseffekt om pgr > plr. */
  pgr: number; plr: number;
  /** Andel köp efter minst 10 % uppgång på 20 dagar. */
  chase: number;
  tradesPerYear: number;
}

/** Beteendemått på spelarens affärer och nuvarande innehav. */
export function behaviour(w: World): Behaviour {
  const log = w.humanTrades ?? [];
  const sells = log.filter((t) => t.qty < 0), buys = log.filter((t) => t.qty > 0);
  const rg = sells.filter((t) => t.price > t.avgCost).length, rl = sells.filter((t) => t.price < t.avgCost).length;
  let pg = 0, pl = 0;
  for (const a of w.accounts) {
    if (a.ownerId !== HUMAN) continue;
    for (const p of a.positions) {
      if (p.qty <= 0) continue;
      const c = w.companies.find((x) => x.id === p.companyId);
      if (!c || c.status === 'bankrupt') continue;
      const pxSEK = toSEK(c.price, c.currency, w.macro);
      if (pxSEK > p.avgCost) pg++; else if (pxSEK < p.avgCost) pl++;
    }
  }
  const withChg = buys.filter((t) => t.chg20 !== undefined);
  const years = Math.max(1 / 4, w.day / 252);
  return {
    trades: log.length, buys: buys.length, sells: sells.length,
    pgr: rg + pg > 0 ? rg / (rg + pg) : 0, plr: rl + pl > 0 ? rl / (rl + pl) : 0,
    chase: withChg.length ? withChg.filter((t) => (t.chg20 ?? 0) >= 0.1).length / withChg.length : 0,
    tradesPerYear: log.length / years,
  };
}

/** Avkastning för spelaren och NORDENINDEX de senaste `days` dagarna (eller sedan start). */
export function returnsVsIndex(w: World, days?: number): { me: number; index: number } {
  const hh = w.humanHistory ?? [], ih = w.indexHistory;
  if (hh.length < 2 || ih.length < 2) return { me: 0, index: 0 };
  const n = Math.min(days ?? Infinity, hh.length - 1, ih.length - 1);
  const me0 = hh[hh.length - 1 - n], ix0 = ih[ih.length - 1 - n];
  return { me: me0 > 0 ? hh[hh.length - 1] / me0 - 1 : 0, index: ix0 > 0 ? ih[ih.length - 1] / ix0 - 1 : 0 };
}

/** Lägger ett begrepp i kö för förklaring första gången spelaren stöter på det. */
export function seeConcept(w: World, id: string): World {
  const c = w.concepts ?? { seen: [], pending: [] };
  if (!CONCEPT_BY_ID.has(id) || c.seen.includes(id) || c.pending.includes(id)) return w;
  return { ...w, concepts: { seen: c.seen, pending: [...c.pending, id] } };
}
/** Spelaren har läst förklaringen. */
export function ackConcept(w: World, id: string): World {
  const c = w.concepts ?? { seen: [], pending: [] };
  if (!c.pending.includes(id)) return w;
  return { ...w, concepts: { seen: [...c.seen, id], pending: c.pending.filter((x) => x !== id) } };
}

// ---------- Prestationer ----------
export interface Achievement { id: string; title: string; text: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'forsta-affaren', title: 'Första affären', text: 'Du har gjort din första affär.' },
  { id: 'flaggning', title: 'Flaggat', text: 'Ditt innehav har passerat en flaggningsgräns.' },
  { id: 'kontroll', title: 'Kontrollägare', text: 'Du kontrollerar ett börsbolag.' },
  { id: 'kontroll-a', title: 'Makt med A-aktier', text: 'Du kontrollerar ett bolag med mindre än 30 % av kapitalet.' },
  { id: 'helagt', title: 'Helägt', text: 'Ett bolag du äger har avnoterats efter tvångsinlösen.' },
  { id: 'holding', title: 'Eget holdingbolag', text: 'Du har startat ett holdingbolag.' },
  { id: 'kris-overlevd', title: 'Klarade krisen', text: 'Din förmögenhet växte under en historisk kris.' },
  { id: 'slog-index', title: 'Slog index', text: 'Du har slagit NORDENINDEX under ett helt år.' },
  { id: 'rent-spel', title: 'Rent spel', text: 'Två år utan att väcka Finansinspektionens intresse.' },
  { id: 'miljardar', title: 'Miljardär', text: 'Din förmögenhet har passerat en miljard kronor.' },
  { id: 'notering', title: 'Från garage till börs', text: 'Ett startupbolag du investerat i har noterats.' },
  { id: 'eftertanke', title: 'Eftertanke', text: 'Du har besvarat frågorna efter en kris.' },
];
const ACH_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

function humanControlled(w: World) {
  return w.companies.filter((c) => c.status !== 'bankrupt' && c.controllerId && ultimateOwner(w, c.controllerId) === HUMAN);
}

/** Låser upp prestationer som uppfyllts (körs dagligen). */
export function checkAchievements(w0: World): World {
  if (!w0.players.some((p) => p.id === HUMAN)) return w0;
  const have = new Set(w0.achievements ?? []);
  const got: string[] = [];
  const test = (id: string, ok: () => boolean) => { if (!have.has(id) && ok()) got.push(id); };
  const ctrl = humanControlled(w0);
  const seen = [...(w0.concepts?.seen ?? []), ...(w0.concepts?.pending ?? [])];
  test('forsta-affaren', () => (w0.humanTrades ?? []).length > 0);
  test('flaggning', () => seen.includes('flaggning'));
  test('kontroll', () => ctrl.length > 0);
  test('kontroll-a', () => { const h = holdingsFromAccounts(w0.accounts); const cm = controllersOf(w0); return ctrl.some((c) => c.status === 'listed' && capitalShare(h, HUMAN, c, cm) < 0.3); });
  test('helagt', () => ctrl.some((c) => c.status === 'delisted'));
  test('holding', () => w0.accounts.some((a) => a.ownerId === HUMAN && a.type === 'HOLDING'));
  test('kris-overlevd', () => (w0.reflections ?? []).some((r) => r.me > 0));
  test('slog-index', () => { if ((w0.humanHistory ?? []).length <= 252 || w0.indexHistory.length <= 252) return false; const r = returnsVsIndex(w0, 252); return r.me > r.index; });
  test('rent-spel', () => { const p = w0.players.find((x) => x.id === HUMAN); return w0.day >= 504 && (w0.humanTrades ?? []).length >= 10 && (p?.heat ?? 0) === 0 && w0.day - (p?.lastHeatDay ?? -Infinity) >= 504; });
  test('miljardar', () => ((w0.humanHistory ?? []).at(-1) ?? 0) >= 1e9);
  test('notering', () => w0.startups.some((s) => s.status === 'noterad' && (s.investors[HUMAN] ?? 0) > 0));
  test('eftertanke', () => (w0.reflections ?? []).some((r) => r.answers?.some((x) => x.trim().length > 0)));
  if (!got.length) return w0;
  const news = got.map((id) => ({ day: w0.day, title: `Prestation: ${ACH_BY_ID.get(id)!.title}`, body: ACH_BY_ID.get(id)!.text, tone: 'positiv' as const }));
  return { ...w0, achievements: [...have, ...got], news: [...w0.news, ...news].slice(-500) };
}

// ---------- Utmaningar ----------
export interface ChallengeDef { id: string; title: string; text: string; days: number }
export const CHALLENGES: ChallengeDef[] = [
  { id: 'kontroll-a', title: 'Kontroll för under 100 Mkr', text: 'Ta kontroll över ett börsbolag och betala mindre än 100 miljoner kronor för aktierna. Tips: A-aktier med många röster.', days: 504 },
  { id: 'blankaren', title: 'Pressa blankaren', text: 'En hedgefond blankar Polstjärnan Gruv. Få upp kursen 40 % inom 63 börsdagar så tvingas den köpa tillbaka.', days: 63 },
  { id: 'first-north', title: 'Notera ett First North-bolag', text: 'Investera i ett startupbolag och ta det till notering inom tre år.', days: 756 },
];
const CH_BY_ID = new Map(CHALLENGES.map((c) => [c.id, c]));
const chNews = (w: World, title: string, body: string, tone: 'positiv' | 'negativ' | 'neutral' | 'regel', companyId?: string): World =>
  ({ ...w, news: [...w.news, { day: w.day, title, body, tone, ...(companyId ? { companyId } : {}) }].slice(-500) });

export function startChallenge(w: World, id: string): { world: World; error?: string } {
  const def = CH_BY_ID.get(id);
  if (!def) return { world: w, error: 'Utmaningen finns inte.' };
  if ((w.challenges ?? []).some((c) => c.id === id && c.status === 'pågår')) return { world: w, error: 'Utmaningen pågår redan.' };
  let ref: number | undefined;
  let ww = w;
  if (id === 'blankaren') {
    const pol = w.companies.find((c) => c.id === 'fx-pol');
    if (!pol || pol.status !== 'listed') return { world: w, error: 'Polstjärnan Gruv är inte noterat längre.' };
    ref = pol.price;
    ww = chNews(ww, 'Blankningsrapport: hedgefond blankar Polstjärnan Gruv', 'En utländsk hedgefond har blankat 8 % av aktierna och tror att gruvprojektet är övervärderat.', 'regel', pol.id);
  }
  const pre = id === 'kontroll-a' ? humanControlled(w).map((c) => c.id) : undefined;
  const st = { id, startDay: w.day, deadline: w.day + def.days, status: 'pågår' as const, ...(ref !== undefined ? { ref } : {}), ...(pre ? { pre } : {}) };
  return { world: { ...ww, challenges: [...(ww.challenges ?? []).filter((c) => c.id !== id), st] } };
}

function challengeDone(w: World, id: string, startDay: number, ref?: number, pre: string[] = []): boolean {
  if (id === 'blankaren') { const p = w.companies.find((c) => c.id === 'fx-pol'); return !!p && !!ref && p.status === 'listed' && p.price >= ref * 1.4; }
  if (id === 'first-north') return w.startups.some((s) => s.status === 'noterad' && (s.investors[HUMAN] ?? 0) > 0 && s.companyId !== undefined && (w.companies.find((c) => c.id === s.companyId)?.history.length ?? 9999) <= w.day - startDay + 1);
  if (id === 'kontroll-a') {
    return humanControlled(w).filter((c) => !pre.includes(c.id)).some((c) => {
      const cost = w.accounts.filter((a) => ultimateOwner(w, a.ownerId) === HUMAN).flatMap((a) => a.positions.filter((p) => p.companyId === c.id && p.qty > 0)).reduce((s, p) => s + p.qty * p.avgCost, 0);
      return cost > 0 && cost < 100e6;
    });
  }
  return false;
}

/** Dagligt steg för pågående utmaningar. */
export function stepChallenges(w0: World): World {
  let w = w0;
  for (const ch of w0.challenges ?? []) {
    if (ch.status !== 'pågår') continue;
    const def = CH_BY_ID.get(ch.id)!;
    let status: 'pågår' | 'klar' | 'misslyckad' = 'pågår';
    if (challengeDone(w, ch.id, ch.startDay, ch.ref, ch.pre)) {
      status = 'klar';
      if (ch.id === 'blankaren') { const p = w.companies.find((c) => c.id === 'fx-pol')!; w = shiftPrice(w, p.id, p.price * 1.1); w = chNews(w, 'Blankaren ger upp i Polstjärnan Gruv', 'Hedgefonden köper tillbaka sina aktier och kursen skjuter i höjden.', 'positiv', p.id); }
      w = chNews(w, `Utmaning klar: ${def.title}`, 'Bra jobbat!', 'positiv');
    } else if (w.day >= ch.deadline) {
      status = 'misslyckad';
      w = chNews(w, `Utmaningen misslyckades: ${def.title}`, 'Tiden tog slut. Du kan försöka igen under Lärande.', 'neutral');
    }
    if (status !== 'pågår') w = { ...w, challenges: (w.challenges ?? []).map((x) => (x.id === ch.id ? { ...x, status } : x)) };
  }
  return w;
}
