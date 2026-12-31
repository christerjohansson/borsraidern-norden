import { portfolioValueSEK } from '../engine/accounts';
import { defaultAssumptions, type Assumptions } from '../engine/valuation';
import { processGrade } from '../engine/grade';
import { ELECTION_COUNTRIES, hasElections, nextElection } from '../engine/elections';
import { beginScenario, type ScenarioResult } from '../engine/scenario';
import { endTurn, hotseatAwards, hotseatError, turnOrder, type HotseatAward } from '../engine/hotseat';
import { CHAPTERS, chapterEndDay, type CampaignResult } from '../engine/campaign';
import { holdingValueSEK, ownCompaniesOf, minCapitalSEK, OWN_MIN_HOLDING_SEK, OWN_MIN_CAPITAL_SEK, LIST_MIN_EQUITY_SEK, type OwnKind } from '../engine/ownCompanies';
import { ceoCandidates, type CeoCandidate, type Board } from '../engine/ownBoard';
import { robotValueSEK, STRATEGY_NAMES, type RobotStrategy } from '../engine/robot';
import { PERSONAS, personaById } from '../data/personas';
import type { Account, Action, CompanySeed, LogEntry, CompanyState, Country, GameConfig, ListName, NewsItem, Offer, QuarterlyReport, SectorId, World, WorldStatus, DataQuality, Currency } from '../engine/types';
import { startDay, advanceIntraday, finishDay, clockLabel } from '../engine/intraday';
import { createWorld, stepDay, applyAction, netWorthSEK, controlledMarketCapShare, continueGame, HUMAN_ID } from '../engine/world';
import { actorOf, isHuman, isMultiplayer, learningOf } from '../engine/humans';
import { returnsVsIndex } from '../engine/learning';
import { marketCapLocal, totalShares } from '../engine/company';
import { fairValuePerShare } from '../engine/pricing';
import { toSEK } from '../engine/money';
import { holdingsFromAccounts, voteShare, capitalShare } from '../engine/ownership';
import { ALL_COMPANIES } from '../data/companies';
import { agmView, ownershipView } from './agarmaktView';
import { validateWorld } from '../save/validate';
import { controllersOf, ultimateOwner as ultimateOwnerOf } from '../engine/group';
import { COVENANT_DEBT_EBIT } from '../engine/corporate';
import { SECTOR_BY_ID } from '../data/sectors';
import { buildInstrumentsView, bankView, type InstrumentsView, type BankView } from './instrumentsView';
import { buildCapitalView, type CapitalView } from './capitalView';
import { accountMargin, derivMarketValueSEK } from '../engine/instruments/trading';
import { indexLevel as indexLevelOf } from '../engine/instruments/options';
import { supervisionView, contactsView, learningView, watchView, type SupervisionView, type ContactsView, type LearningView, type WatchView } from './learningView';
import { checkAlerts } from '../engine/watch';
import { validateMod, modHash, MAX_MOD_BYTES } from '../mods/schema';
import { buildResult, verifyResult, type ResultFile, type VerifyResult } from '../classroom/result';
import { ratesView, reportCalendar, propertyView, type RatesView, type ReportRow, type PropertyView } from './ratesView';

export type Speed = 0 | 1 | 5 | 20;
export type ToWorker =
  | { t: 'new'; cfg: GameConfig; mod?: unknown }
  | { t: 'load'; world: World }
  | { t: 'action'; a: Action }
  | { t: 'speed'; daysPerMinute: Speed }
  | { t: 'skipQuarter' }
  | { t: 'skipYear' }
  | { t: 'endTurn' }
  | { t: 'tick'; days: number }
  | { t: 'subtick'; dt: number }
  | { t: 'company'; id: string }
  | { t: 'continue' }
  | { t: 'chain'; underlying: string | null }
  | { t: 'getWorld' }
  | { t: 'result' }
  | { t: 'verify'; file: unknown; code?: string; modHash?: string; index: number }
  /** Bara i spelrum: läraren tar bort en spelare eller låser rummet. */
  | { t: 'kick'; playerId: string }
  | { t: 'lock'; locked: boolean };

export interface CompanyRow {
  id: string; name: string; ticker: string; country: Country; list: ListName; sector: SectorId; currency: Currency;
  price: number; change1d: number; change1y: number; marketCapSEK: number; pe: number | null; evEbit: number | null; yieldPct: number;
  dataQuality: DataQuality; status: CompanyState['status']; controllerId: string | null; listedClasses: { cls: string; votes: number }[];
  myQty: number; myVotes: number; upside: number;
  /** SEK per enhet av bolagets valuta. */
  fxToSEK: number;
  fictional: boolean;
  watched: boolean;
  /** Nettoskuld / rörelseresultat (null om resultatet är noll eller negativt). */
  leverage: number | null;
  /** Rapportdag för väntande kvartalsrapport. */
  pendingReportDay?: number;
}
export interface WorldView {
  /** Spelaren som vyn är byggd för, och om den styr tiden. */
  me: string; isHost: boolean;
  day: number; dateLabel: string; clock: string; status: WorldStatus; continuedAfterGoal: boolean; config: GameConfig; speed: Speed;
  macro: { rates: Record<Country, number>; gdp: Record<Country, number>; inflation: Record<Country, number>; sentiment: number; fx: Record<Currency, number>; oil: number; gold: number };
  companies: CompanyRow[];
  players: { id: string; name: string; color: string; isHuman: boolean; netWorthSEK: number; controlShare: number; style?: string; online?: boolean; personaId?: string; person?: string; trait?: string; quote?: string; risk?: number; ethics?: number; home?: string; grudge?: number; controlled?: number }[];
  myAccounts: (Account & { label: string; valueSEK: number; ltv: number; maxLtv: number; marginCall: boolean; borrowRoom: number })[];
  boardroom: BoardroomRow[];
  /** Kommande årsstämmor där spelaren har minst 1 % av rösterna (v0.12). */
  agms: import('./agarmaktView').AgmRow[];
  /** Ägarkartan: större ägare, innehav, substansrabatt och ägarsfärer (v0.12). */
  ownership: { rows: import('./agarmaktView').OwnershipRow[]; spheres: import('./agarmaktView').Sphere[] };
  offers: (Offer & { companyName: string; bidderName: string })[];
  news: NewsItem[];
  /** v0.15: aktuella händelser på Nordenkartan. */
  mapEvents: MapEvent[];
  /** v0.15: scenariot ur modden. */
  scenario?: { title: string; intro: string; goalText: string; endDay: number; lesson?: string; result?: ScenarioResult };
  /** v0.15: turordningen vid samma dator. `last` är sann när tiden går efter den här spelaren. */
  hotseat?: { active: string; next: string; last: boolean; round: number; turnDays: number; endDay: number; awards?: HotseatAward[] };
  /** v0.14: sparläget. */
  saver?: { monthlySEK: number; fund?: string; depositedSEK: number; valueSEK: number };
  /** v0.14: kampanjkapitlet. */
  campaign?: { chapter: string; title: string; era: string; endDay: number; result?: CampaignResult };
  /** v0.14: Mitt bolag – holdingbolagets egna bolag. */
  own?: { holdingValueSEK: number; minHoldingSEK: number; listMinEquitySEK: number; minCapitalSEK: Record<OwnKind, number>; companies: { id: string; name: string; kind: OwnKind; sector: string; listed: boolean; equitySEK: number; valueSEK: number; licenseDay?: number; ceo: { name: string; skill: number; salarySEK?: number }; candidates: CeoCandidate[]; board?: Board; ipoOpen: boolean }[] };
  /** v0.13: holdingbolagets handelsrobot. */
  robot?: { strategy: RobotStrategy; strategyName: string; active: boolean; cashShare: number; stopLoss: number; capitalSEK: number; valueSEK: number; returnPct: number; indexPct: number; feesPaidSEK: number; trades: { day: number; name: string; qty: number; valueSEK: number; reason: string }[] };
  index: number[];
  /** NORDENINDEX-nivå (bas 1000) och dagsförändring från motorn. */
  indexLevel: number;
  indexChange1d: number;
  pendingMandatory: { companyId: string; companyName: string; deadline: number }[];
  instruments: InstrumentsView;
  capital: CapitalView;
  supervision: SupervisionView;
  contacts: ContactsView;
  learning: LearningView;
  watch: WatchView;
  rates: RatesView;
  reportCalendar: ReportRow[];
}
export interface BoardroomRow {
  companyId: string; name: string; currency: Currency; status: CompanyState['status'];
  policy: CompanyState['policy']; ceo: CompanyState['ceo'];
  revenue: number; ebit: number; margin: number; netDebt: number; cash: number; debt: number;
  baseRd: number; baseMarketing: number; covenantRoom: number; investValueLocal: number; investAccountId: string | null;
  restructuring: CompanyState['restructuring']; votes: number; price: number; shares: number;
  sector: SectorId; bank?: BankView;
  /** v0.14: bolaget är bildat under Mitt bolag. */
  own: boolean;
  ceoIsPlayer: boolean; ceoPay?: { salarySEK: number; bonusPct: number }; hiddenPct: number; hiddenReserves: number; canDirected: boolean; antitrustReview: boolean;
  /** Andel av skulden med bunden ränta just nu. */
  fixedShare: number;
  /** Bolagets obligationer, med dag då de kan lösas in i förtid. */
  bonds: { id: string; coupon: number; maturityDay: number; outstanding: number; callableFromDay?: number; convertible: boolean }[];
  /** Aktier som bolaget äger på sitt investeringskonto och kan dela ut till sina ägare. */
  subsidiaries: { companyId: string; name: string; qty: number; listed: boolean }[];
}
export interface CompanyDetail {
  company: CompanyState; history: number[]; fairValue: number; report?: QuarterlyReport;
  /** v0.14: startantaganden för värderingsverktyget. */
  valuation: Assumptions;
  property?: PropertyView;
  owners: { id: string; name: string; capital: number; votes: number; color: string }[];
}
export type FromWorker =
  | { t: 'snapshot'; view: WorldView }
  | { t: 'error'; message: string }
  | { t: 'companyDetail'; detail: CompanyDetail }
  | { t: 'world'; world: World }
  | { t: 'result'; file: ResultFile }
  | { t: 'verified'; index: number; result: VerifyResult };

/** dayLimit: sista börsdagen i webbversionen; tiden stannar där. */
export interface EngineState { world: World | null; speed: Speed; seeds: CompanySeed[]; chainFor?: string | null; dayLimit?: number }
export const initialState = (seeds: CompanySeed[] = ALL_COMPANIES, dayLimit?: number): EngineState => ({ world: null, speed: 0, seeds, chainFor: null, ...(dayLimit ? { dayLimit } : {}) });
const atLimit = (state: EngineState, w: World) => !!state.dayLimit && w.day >= state.dayLimit;
export const LIMIT_MESSAGE = 'Ditt spelår i webbversionen är slut. Ladda ner fullversionen för att spela vidare.';

export function dateLabel(day: number): string {
  const year = Math.floor(day / 252) + 1;
  const q = Math.floor((day % 252) / 63) + 1;
  return `År ${year} · Kvartal ${q} · Dag ${day}`;
}

const downsample = (xs: number[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor((i * (xs.length - 1)) / (n - 1))]));

/** Indexfält; under börsdagen skattas dagens index från aktuella kurser så att stängningen inte syns i förväg. */
function indexFields(w: World): { index: number[]; indexLevel: number; indexChange1d: number } {
  const h = w.indexHistory;
  if (!w.intraday || h.length < 2) {
    return { index: downsample(h, 400), indexLevel: indexLevelOf(w), indexChange1d: h.length >= 2 && h[h.length - 2] > 0 ? h[h.length - 1] / h[h.length - 2] - 1 : 0 };
  }
  let num = 0, den = 0;
  for (const c of w.companies) {
    if (c.status !== 'listed' || c.history.length < 2) continue;
    const sh = totalShares(c), fx = toSEK(1, c.currency, w.macro);
    num += sh * c.price * fx; den += sh * c.history[c.history.length - 2] * fx;
  }
  const ratio = den > 0 ? num / den : 1;
  const now = h[h.length - 2] * ratio;
  const hist = [...h.slice(0, -1), now];
  return { index: downsample(hist, 400), indexLevel: indexLevelOf({ ...w, indexHistory: hist }), indexChange1d: ratio - 1 };
}

/** En rad i lärarens topplista. */
export interface LeaderRow { id: string; name: string; wealthSEK: number; vsIndex: number; karma: number; heatStage: number; trades: number; online: boolean; grade: number | null }

/** Topplistan över de mänskliga spelarna, sorterad på förmögenhet. */
export function leaderboard(w: World, online: Record<string, boolean> = {}): LeaderRow[] {
  return w.players.filter((p) => p.isHuman).map((p) => {
    const r = returnsVsIndex(w, undefined, p.id);
    return { id: p.id, name: p.name, wealthSEK: netWorthSEK(w, p.id), vsIndex: r.me - r.index, karma: p.karma ?? 0, heatStage: p.heatStage ?? 0, trades: learningOf(w, p.id).trades.length, online: !!online[p.id], grade: processGrade(w, p.id).total };
  }).sort((a, b) => b.wealthSEK - a.wealthSEK);
}

/** Ögonblicksbild för en spelare. Allt som heter "mitt" och "mina" räknas för `viewer`. */
function ownView(w: World, viewer: string): { own?: WorldView['own'] } {
  if (!w.accounts.some((a) => a.ownerId === viewer && a.type === 'HOLDING')) return {};
  const h = w.accounts.find((a) => a.ownerId === viewer && a.type === 'HOLDING')!;
  return { own: {
    holdingValueSEK: holdingValueSEK(w, viewer), minHoldingSEK: OWN_MIN_HOLDING_SEK, listMinEquitySEK: LIST_MIN_EQUITY_SEK,
    minCapitalSEK: { invest: OWN_MIN_CAPITAL_SEK, operativ: OWN_MIN_CAPITAL_SEK, bank: minCapitalSEK(w, 'bank'), forsakring: minCapitalSEK(w, 'forsakring') },
    companies: ownCompaniesOf(w, viewer).map((c) => {
      const qty = h.positions.filter((p) => p.companyId === c.id).reduce((s2, p) => s2 + p.qty, 0);
      return { id: c.id, name: c.name, kind: c.ownKind ?? 'operativ', sector: c.sector, listed: c.status === 'listed', equitySEK: toSEK(c.equity, c.currency, w.macro), valueSEK: toSEK(qty * c.price, c.currency, w.macro),
        ...(c.licenseDay !== undefined && w.day < c.licenseDay ? { licenseDay: c.licenseDay } : {}),
        ceo: { name: c.ceo.name, skill: c.ceo.skill, ...(c.ceoSalarySEK ? { salarySEK: c.ceoSalarySEK } : {}) }, candidates: ceoCandidates(w, c), ...(c.board ? { board: c.board } : {}),
        ipoOpen: w.ipos.some((i) => i.companyId === c.id && i.status === 'öppen') };
    }),
  } };
}

function robotView(w: World, viewer: string): { robot?: WorldView['robot'] } {
  const r = w.robots?.find((x) => x.owner === viewer);
  if (!r) return {};
  const nameOf = (key: string) => (key.startsWith('FND:') ? w.funds.find((f) => f.id === key.slice(4))?.name : w.companies.find((c) => c.id === key)?.name) ?? key;
  const value = robotValueSEK(w, r);
  return { robot: { strategy: r.strategy, strategyName: STRATEGY_NAMES[r.strategy], active: r.active, cashShare: r.cashShare, stopLoss: r.stopLoss, capitalSEK: r.capitalSEK, valueSEK: value, returnPct: r.capitalSEK > 0 ? value / r.capitalSEK - 1 : 0, indexPct: indexLevelOf(w) / r.startIndex - 1, feesPaidSEK: r.feesPaidSEK, trades: r.log.slice(-8).reverse().map((t) => ({ day: t.day, name: nameOf(t.key), qty: t.qty, valueSEK: t.valueSEK, reason: t.reason })) } };
}

export interface MapEvent { kind: 'storm' | 'olja' | 'el' | 'hamn' | 'val'; country?: Country; title: string; day: number }
const MAP_KIND: Record<string, MapEvent['kind']> = { 'forsakring-storm': 'storm', 'oljechock-upp': 'olja', 'oljechock-ned': 'olja', 'elpris-upp': 'el', 'strejk-hamn': 'hamn' };
/** De senaste nyheterna. Vid samma dator är listan längre, och spelarens egna nyheter finns kvar till nästa tur. */
function newsFor(w: World, viewer: string): NewsItem[] {
  const all = w.news.filter((n) => !n.to || n.to === viewer);
  if (!w.hotseat) return all.slice(-50).reverse();
  return all.filter((n, i) => i >= all.length - 150 || (n.to === viewer && w.day - n.day <= 70)).reverse();
}

/** Händelser de senaste 15 börsdagarna och val inom 20 dagar; den senaste av varje slag. */
function mapEvents(w: World): MapEvent[] {
  const out = new Map<string, MapEvent>();
  for (const n of w.news) {
    if (!n.event || w.day - n.day > 15) continue;
    const val = n.event.startsWith('val-');
    const kind = val ? 'val' as const : Object.hasOwn(MAP_KIND, n.event) ? MAP_KIND[n.event] : undefined;
    if (kind) out.set(val ? n.event : kind, { kind, title: n.title, day: n.day, ...(val ? { country: n.event.slice(4) as Country } : {}) });
  }
  if (hasElections(w)) for (const c of ELECTION_COUNTRIES) {
    const d = nextElection(c, w.day + 1);
    if (d - w.day <= 20 && w.companies.some((x) => x.country === c && x.status === 'listed')) out.set(`val-${c}`, { kind: 'val', country: c, title: `Val om ${d - w.day} ${d - w.day === 1 ? 'börsdag' : 'börsdagar'}`, day: d });
  }
  return [...out.values()];
}

function scenarioView(w: World): { scenario?: WorldView['scenario'] } {
  const s = w.config.scenario ? w.modFile?.scenario : undefined;
  if (!s) return {};
  const g = s.goal;
  const goalText = g.kind === 'index' ? 'Slå NORDENINDEX' : g.kind === 'formogenhet' ? `Nå en förmögenhet på ${Math.round(g.valueSEK).toLocaleString('sv-SE')} kr` : `Ta kontroll över ${w.companies.find((c) => c.id === g.companyId)?.name ?? g.companyId}`;
  return { scenario: { title: s.title, intro: s.intro, goalText, endDay: s.days, ...(s.lesson ? { lesson: s.lesson } : {}), ...(w.scenarioState?.result ? { result: w.scenarioState.result } : {}) } };
}

function hotseatView(w: World): { hotseat?: WorldView['hotseat'] } {
  const cfg = w.config.hotseat;
  if (!cfg || !w.hotseat) return {};
  const order = turnOrder(w), i = order.indexOf(w.hotseat.active), last = i === order.length - 1;
  // Nästa runda börjar spelaren efter den som började den här.
  return { hotseat: { active: w.hotseat.active, next: last ? order[1 % order.length] : order[i + 1], last, round: w.hotseat.round, turnDays: cfg.turnDays, endDay: cfg.years * 252, ...(w.status !== 'pågår' ? { awards: hotseatAwards(w) } : {}) } };
}

/** Personens namn, kännetecken och citat, ur spelets personer eller moddens. */
function personaText(w: World, id: string | undefined): { person?: string; trait?: string; quote?: string } {
  const ps = id ? personaById(id, [...(w.modFile?.personas ?? []), ...PERSONAS]) : undefined;
  return ps ? { person: ps.person, trait: ps.trait, quote: ps.quote } : {};
}

export function buildView(w: World, speed: Speed, chainFor: string | null = null, viewer = HUMAN_ID, opts: { isHost?: boolean; online?: Record<string, boolean> } = {}): WorldView {
  const h = holdingsFromAccounts(w.accounts);
  const ctrlMap = controllersOf(w);
  const mine = new Map<string, number>();
  for (const a of w.accounts) if (a.ownerId === viewer) for (const p of a.positions) mine.set(p.companyId, (mine.get(p.companyId) ?? 0) + p.qty);
  const watched = new Set(learningOf(w, viewer).watchlist);
  const companies: CompanyRow[] = w.companies.map((c) => {
    const hist = c.history;
    const prev = hist.length > 1 ? hist[hist.length - 2] : c.price;
    const yearAgo = hist.length > 252 ? hist[hist.length - 253] : hist[0];
    const mcap = marketCapLocal(c);
    const ni = c.ttmNetIncome;
    const dps = c.lastReport ? c.lastReport.dividendPerShare : c.dividendPerShare;
    return {
      id: c.id, name: c.name, ticker: c.ticker, country: c.country, list: c.list, sector: c.sector, currency: c.currency,
      price: c.price, change1d: c.price / prev - 1, change1y: c.price / yearAgo - 1, marketCapSEK: toSEK(mcap, c.currency, w.macro),
      pe: ni > 0 ? mcap / ni : null, evEbit: c.ttmEbit > 0 ? (mcap + c.debt - c.cash) / c.ttmEbit : null, yieldPct: c.price > 0 ? (dps / c.price) * 100 : 0,
      dataQuality: c.dataQuality, status: c.status, controllerId: c.controllerId,
      listedClasses: c.shareClasses.filter((s) => s.listed).map((s) => ({ cls: s.cls, votes: s.votesPerShare })),
      myQty: mine.get(c.id) ?? 0, myVotes: mine.has(c.id) ? voteShare(h, viewer, c, {}) : 0,
      upside: c.status === 'listed' ? fairValuePerShare(c, w.macro) / c.price - 1 : 0,
      fxToSEK: toSEK(1, c.currency, w.macro),
      fictional: !!c.fictional, watched: watched.has(c.id), leverage: c.ttmEbit > 0 ? (c.debt - c.cash) / c.ttmEbit : null,
      ...(c.pendingReport && c.pendingReport.publishDay > w.day ? { pendingReportDay: c.pendingReport.publishDay } : {}),
    };
  });
  const m = w.macro;
  const pick = <K extends keyof (typeof m.perCountry)['SE']>(k: K) => Object.fromEntries(Object.entries(m.perCountry).map(([c, v]) => [c, v[k]])) as Record<Country, number>;
  const name = (id: string) => w.players.find((p) => p.id === id)?.name ?? id;
  return {
    me: viewer, isHost: opts.isHost ?? true,
    day: w.day, dateLabel: dateLabel(w.day), clock: w.intraday ? clockLabel(w.intraday.f) : '17:30', status: w.status, continuedAfterGoal: w.continuedAfterGoal, config: w.config, speed,
    macro: { rates: pick('policyRate'), gdp: pick('gdpGrowth'), inflation: pick('inflation'), sentiment: m.sentiment, fx: m.fx, oil: m.commodities.oil, gold: m.commodities.gold },
    companies,
    players: w.players.map((p) => ({ id: p.id, name: p.name, color: p.color, isHuman: p.isHuman, netWorthSEK: netWorthSEK(w, p.id), controlShare: controlledMarketCapShare(w, p.id), style: p.ai?.style, ...(p.ai ? { personaId: p.ai.personaId, ...personaText(w, p.ai.personaId), risk: p.ai.risk, ethics: p.ai.ethics, home: p.ai.home, grudge: p.ai.grudge?.[viewer] ?? 0, controlled: w.companies.filter((c) => c.status === 'listed' && c.controllerId && ultimateOwnerOf(w, c.controllerId) === p.id).length } : {}), ...(opts.online && p.isHuman ? { online: !!opts.online[p.id] } : {}) })),
    myAccounts: w.accounts.filter((a) => a.ownerId === viewer || (a.ownerId.startsWith('company:') && ctrlMap[a.ownerId.slice(8)] === viewer)).map((a) => {
      const ms = accountMargin(w, a);
      const value = derivMarketValueSEK(w, a) + a.cashSEK - a.loanSEK - (a.acquisitionLoanSEK ?? 0) + a.positions.reduce((s, p) => { const c = w.companies.find((x) => x.id === p.companyId); return c ? s + toSEK(p.qty * c.price, c.currency, w.macro) : s; }, 0);
      const owner = a.type === 'BOLAG' ? w.companies.find((c) => `company:${c.id}` === a.ownerId) : undefined;
      const label = a.type === 'AF' ? 'AF-konto' : a.type === 'ISK' ? 'ISK' : a.type === 'KF' ? 'Kapitalförsäkring' : a.type === 'HOLDING' ? (a.name ?? 'Holdingbolag') : `${owner?.name ?? 'Bolag'} (investeringskonto)`;
      return { ...a, label, valueSEK: value, ltv: ms.ltv, maxLtv: ms.maxLtv, marginCall: ms.call, borrowRoom: Math.max(0, ms.allowed - ms.netDebt) };
    }),
    boardroom: w.companies.filter((c) => c.status !== 'bankrupt' && ctrlMap[c.id] === viewer).map((c) => {
      const s = SECTOR_BY_ID[c.sector];
      return {
        companyId: c.id, name: c.name, currency: c.currency, status: c.status, policy: c.policy, ceo: c.ceo,
        revenue: c.ttmRevenue, ebit: c.ttmEbit, margin: c.ttmRevenue > 0 ? c.ttmEbit / c.ttmRevenue : 0, netDebt: c.debt - c.cash, cash: c.cash, debt: c.debt,
        baseRd: s.baseRd, baseMarketing: s.baseMarketing, covenantRoom: Math.max(0, COVENANT_DEBT_EBIT * c.ttmEbit - c.debt), investValueLocal: c.investValueLocal,
        investAccountId: c.investAccountId, restructuring: c.restructuring, votes: voteShare(h, viewer, c, ctrlMap), price: c.price, shares: totalShares(c),
        sector: c.sector, bank: bankView(w, c.id, viewer),
        own: !!c.founder,
        ceoIsPlayer: c.ceoIsPlayer === viewer, ...(c.ceoPay ? { ceoPay: { salarySEK: c.ceoPay.salarySEK, bonusPct: c.ceoPay.bonusPct } } : {}),
        hiddenPct: c.policy.hiddenPct ?? 0, hiddenReserves: c.hiddenReserves ?? 0, canDirected: voteShare(h, viewer, c, ctrlMap) >= 2 / 3,
        antitrustReview: (w.antitrustCases ?? []).some((x) => x.companyId === c.id && x.status === 'utreds'),
        fixedShare: c.property?.fixedShare ?? (c.rateFix && w.macro.day < c.rateFix.untilDay ? c.rateFix.share : 0),
        subsidiaries: (() => {
          const inv = c.investAccountId ? w.accounts.find((a) => a.id === c.investAccountId) : undefined;
          return inv ? inv.positions.filter((p) => p.qty > 0).map((p) => { const t = w.companies.find((x) => x.id === p.companyId); return { companyId: p.companyId, name: t?.name ?? p.companyId, qty: p.qty, listed: t?.status === 'listed' }; }).filter((x, i, a) => a.findIndex((y) => y.companyId === x.companyId) === i) : [];
        })(),
        bonds: w.bonds.filter((b) => b.issuer === c.id).map((b) => ({ id: b.id, coupon: b.coupon, maturityDay: b.maturityDay, outstanding: b.outstanding, ...(b.callableFromDay !== undefined ? { callableFromDay: b.callableFromDay } : {}), convertible: !!b.convertPrice })),
      };
    }),
    agms: agmView(w, viewer), ownership: ownershipView(w),
    offers: w.offers.filter((o) => o.status === 'öppen' || w.day - o.closeDay < 63).map((o) => ({ ...o, companyName: w.companies.find((c) => c.id === o.companyId)?.name ?? o.companyId, bidderName: name(o.bidder) })),
    // Personliga nyheter (tips, larm, tillsyn) visas bara för spelaren de gäller.
    news: newsFor(w, viewer),
    ...robotView(w, viewer),
    ...ownView(w, viewer),
    mapEvents: mapEvents(w),
    ...hotseatView(w),
    ...scenarioView(w),
    ...(w.config.saver ? { saver: { ...w.config.saver, depositedSEK: w.saverState?.depositedSEK ?? 0, valueSEK: (() => { const a = w.accounts.find((x) => x.ownerId === viewer && x.type === 'ISK'); return a ? portfolioValueSEK(a, w.companies, w.macro) + derivMarketValueSEK(w, a) : 0; })() } } : {}),
    ...(w.config.campaign ? { campaign: { chapter: w.config.campaign.chapter, title: CHAPTERS.find((c) => c.id === w.config.campaign!.chapter)?.title ?? '', era: CHAPTERS.find((c) => c.id === w.config.campaign!.chapter)?.era ?? '', endDay: chapterEndDay(w.config.campaign.chapter), ...(w.campaignResult ? { result: w.campaignResult } : {}) } } : {}),
    ...indexFields(w),
    pendingMandatory: w.pendingMandatory.filter((p) => p.owner === viewer).map((p) => ({ companyId: p.companyId, companyName: w.companies.find((c) => c.id === p.companyId)?.name ?? '', deadline: p.deadline })),
    instruments: buildInstrumentsView(w, chainFor, viewer),
    capital: buildCapitalView(w, viewer),
    supervision: supervisionView(w, viewer), contacts: contactsView(w, viewer), learning: learningView(w, viewer), watch: watchView(w, viewer),
    rates: ratesView(w), reportCalendar: reportCalendar(w, 15, new Set(mine.keys())),
  };
}

export function companyDetail(w: World, id: string, viewer = HUMAN_ID): CompanyDetail | null {
  const c00 = w.companies.find((x) => x.id === id);
  if (!c00) return null;
  // Dolda reserver är kontrollägarens hemlighet: andra ser dem inte.
  const own = !!c00.controllerId && ultimateOwnerOf(w, c00.controllerId) === viewer;
  const c0 = own ? c00 : { ...c00, hiddenReserves: undefined, policy: { ...c00.policy, hiddenPct: 0 } };
  // Under börsdagen visas aktuell kurs i stället för dagens (redan uträknade) stängning.
  const c = w.intraday && c0.history.length >= 2 && w.intraday.to[c0.id] !== undefined ? { ...c0, history: [...c0.history.slice(0, -1), c0.price] } : c0;
  const h = holdingsFromAccounts(w.accounts);
  const owners = w.players.map((p) => ({ id: p.id, name: p.name, color: p.color, capital: capitalShare(h, p.id, c), votes: voteShare(h, p.id, c, {}) })).filter((o) => o.capital > 0);
  const listedOwned = owners.reduce((s, o) => s + o.capital, 0);
  owners.push({ id: 'ovriga', name: 'Övriga ägare (fondbolag, institutioner, privatpersoner)', color: '#718096', capital: Math.max(0, 1 - listedOwned), votes: Math.max(0, 1 - owners.reduce((s, o) => s + o.votes, 0)) });
  const property = propertyView(c, w.macro);
  return { company: c, history: c.history, fairValue: fairValuePerShare(c, w.macro), valuation: defaultAssumptions(c, w.macro), report: c.lastReport, owners, ...(property ? { property } : {}) };
}

/**
 * Kontroller och normalisering av en åtgärd från gränssnittet. Samma regler gäller vid omspelning av klassrumsspel.
 * Åtgärder från gränssnittet gäller alltid den mänskliga spelaren.
 */
export function authorize(w: World, a0: Action): { a: Action } | { error: string } {
  if (w.status === 'slut') return { error: 'Klassrumsspelet är slut. Ladda ner resultatet och lämna in det.' };
  const who = actorOf(a0);
  if (!isHuman(w, who)) return { error: 'Okänd spelare.' };
  const acctId = a0.type === 'order' || a0.type === 'deriv' || a0.type === 'subscribe' || a0.type === 'strategy' || a0.type === 'convert' ? a0.accountId
    : a0.type === 'offer' ? a0.offer.accountId : a0.type === 'repayLoan' || a0.type === 'borrow' ? a0.accountId : a0.type === 'transfer' ? a0.fromAccountId : null;
  const acct = acctId ? w.accounts.find((x) => x.id === acctId) : undefined;
  if (acctId && !acct) return { error: 'Okänt konto.' };
  if (acct && acct.ownerId !== who && controllersOf(w)[acct.ownerId.replace('company:', '')] !== who)
    return { error: acct.ownerId.startsWith('company:') ? 'Du kontrollerar inte längre bolaget som äger kontot.' : 'Kontot tillhör en annan spelare.' };
  if (a0.type === 'transfer') {
    const to = w.accounts.find((x) => x.id === a0.toAccountId);
    if (to && to.ownerId !== who) return { error: 'Kontot tillhör en annan spelare.' };
  }
  if (a0.type === 'offer' && a0.offer.bidder !== who && controllersOf(w)[a0.offer.bidder.replace('company:', '')] !== who)
    return { error: 'Du kan bara lägga bud i eget namn eller för bolag du kontrollerar.' };
  if ((a0.type === 'corp' && a0.actor !== who) || (a0.type === 'squeezeOut' && a0.owner !== who))
    return { error: 'Åtgärden gäller en annan spelare.' };
  if (a0.type === 'corp' || a0.type === 'withdraw') {
    // Bolagsbeslut kräver kontroll, och bara egna bud kan återkallas.
    if (a0.type === 'corp' && controllersOf(w)[a0.companyId] !== who) return { error: 'Du kontrollerar inte bolaget.' };
    if (a0.type === 'withdraw') { const o = w.offers.find((x) => x.id === a0.offerId); if (o && o.bidder !== who && controllersOf(w)[o.bidder.replace('company:', '')] !== who) return { error: 'Budet tillhör en annan spelare.' }; }
  }
  // Åtgärder från gränssnittet gäller alltid spelaren själv.
  const a = a0.type === 'startFund' || a0.type === 'fundTrade' || a0.type === 'invest' ? { ...a0, owner: who } : a0;
  if (a.type === 'reflect' && w.dilemmas.some((d) => (d.owner ?? HUMAN_ID) === who)) return { error: 'Gör ditt val i dilemmat först.' };
  return { a };
}

/**
 * Sätter åtgärdens aktör. Servern anger aktören från spelarens nyckel; i enspelarläget finns ingen,
 * och klienten kan aldrig välja aktör själv (ett medskickat fält tas bort, utom bolagsbeslutens egen aktör som prövas av authorize).
 */
export function withActor(a: Action, actor?: string): Action {
  if (actor) return { ...a, actor } as Action;
  if (a.type === 'corp') return a;
  const { actor: _drop, ...rest } = a;
  return rest as Action;
}

/** I klassrumsspel loggas varje genomfört beslut med dag och klockslag. */
function logged(before: World, after: World, a: LogEntry['a']): World {
  if (!before.config.classroom) return after;
  return { ...after, log: [...(before.log ?? []), { day: before.day, f: before.intraday?.f ?? 1, a }] };
}

/** Nytt spel, eventuellt med modd. Modden kontrolleras här oavsett vad klienten har gjort. */
export function newWorld(cfg0: GameConfig, mod: unknown, seeds: CompanySeed[]): { world: World } | { error: string } {
  const { mod: wanted, ...cfg } = cfg0;
  const seatError = hotseatError(cfg.hotseat);
  if (seatError) return { error: seatError };
  const withLog = (w: World): World => (cfg.classroom ? { ...w, log: [] } : w);
  if (cfg.scenario && (mod === undefined || mod === null)) return { error: 'Ett scenario kräver en modd.' };
  if (mod === undefined || mod === null) return { world: withLog(createWorld(cfg, seeds)) };
  if (JSON.stringify(mod).length > MAX_MOD_BYTES) return { error: 'Modden är för stor (högst 1 MB).' };
  const v = validateMod(mod);
  if ('errors' in v) return { error: `Modden kan inte användas: ${v.errors.slice(0, 3).join(' ')}${v.errors.length > 3 ? ` (och ${v.errors.length - 3} fel till)` : ''}` };
  // Utan egna bolag spelas modden med spelets vanliga bolag.
  const only = !!wanted?.only && v.mod.companies.length > 0;
  const sc = cfg.scenario && !cfg.hotseat && !cfg.classroom && !cfg.campaign && !cfg.saver && !cfg.room ? v.mod.scenario : undefined;
  if (cfg.scenario && !sc) return { error: 'Scenariot kan inte spelas: modden saknar scenario, eller så är ett annat spelläge valt.' };
  const world0 = only ? v.mod.companies : [...seeds, ...v.mod.companies];
  const need = sc ? [...(sc.goal.kind === 'kontroll' ? [sc.goal.companyId] : []), ...[sc.start, ...sc.steps.map((s) => s.effect)].flatMap((e) => Object.keys(e?.companies ?? {}))] : [];
  if (need.some((id) => !world0.some((c) => c.id === id))) return { error: 'Scenariot använder bolag som inte finns i spelet. Avmarkera Spela bara med moddens bolag.' };
  const full: GameConfig = { ...cfg, ...(sc ? { mode: 'sandlåda' as const, goal: undefined, startCapitalSEK: sc.startCapitalSEK, aiCount: sc.aiCount, eventFrequency: sc.eventFrequency } : {}), mod: { name: v.mod.name, hash: modHash(v.mod), only } };
  const pool = v.mod.personas ?? [];
  // Moddens motspelare kommer först; resten av platserna fylls med de valda eller de första i poolen.
  const picked = [...pool.map((p) => p.id), ...(full.personas ?? []).filter((id) => !pool.some((p) => p.id === id))];
  const world = createWorld(pool.length ? { ...full, personas: picked } : full, world0, undefined, pool);
  return { world: withLog(beginScenario({ ...world, modFile: v.mod })) };
}

/** `opts.snapshots: false` hoppar över ögonblicksbilden (spelrummet bygger egna, en per spelare). */
export function handleMessage(state: EngineState, msg: ToWorker, actor?: string, opts: { snapshots?: boolean } = {}): { state: EngineState; out: FromWorker[] } {
  try {
    return handleUnsafe(state, msg, actor, opts.snapshots !== false);
  } catch (e) {
    return { state: msg.t === 'tick' || msg.t === 'skipQuarter' || msg.t === 'skipYear' ? { ...state, speed: 0 } : state, out: [{ t: 'error', message: e instanceof Error && e.message.startsWith('Sparfilen') ? e.message : `Ett fel uppstod i simuleringen: ${e instanceof Error ? e.message : String(e)}` }] };
  }
}

function handleUnsafe(state: EngineState, msg: ToWorker, actor?: string, snapshots = true): { state: EngineState; out: FromWorker[] } {
  const snap = (s: EngineState): FromWorker[] => (snapshots && s.world ? [{ t: 'snapshot', view: buildView(s.world, s.speed, s.chainFor ?? null, s.world.hotseat?.active ?? HUMAN_ID) }] : []);
  // Vid samma dator gäller allt den vars tur det är, och tiden går bara mellan rundorna.
  if (!actor && state.world?.hotseat) {
    actor = state.world.hotseat.active;
    if (['speed', 'tick', 'subtick', 'skipQuarter', 'skipYear'].includes(msg.t) && !(msg.t === 'speed' && msg.daysPerMinute === 0)) return { state: { ...state, speed: 0 }, out: [{ t: 'error', message: 'Tiden går när alla spelare är klara med sin tur.' }] };
  }
  switch (msg.t) {
    case 'new': {
      const r = newWorld(msg.cfg, msg.mod, state.seeds);
      if ('error' in r) return { state, out: [{ t: 'error', message: r.error }] };
      const s = { ...state, world: r.world, speed: 0 as Speed }; return { state: s, out: snap(s) };
    }
    case 'load': { const s = { ...state, world: finishDay(validateWorld(msg.world)), speed: 0 as Speed }; return { state: s, out: snap(s) }; }
    case 'speed': {
      const solo = !state.world || !isMultiplayer(state.world);
      if (msg.daysPerMinute > 0 && state.world && atLimit(state, state.world)) return { state: { ...state, speed: 0 }, out: [{ t: 'error', message: LIMIT_MESSAGE }] };
      if (msg.daysPerMinute > 0 && solo && state.world?.dilemmas?.length) return { state: { ...state, speed: 0 }, out: [{ t: 'error', message: 'Gör ditt val i dilemmat först.' }] };
      if (msg.daysPerMinute > 0 && solo && state.world && learningOf(state.world, HUMAN_ID).reflections.some((r) => r.answers === undefined)) return { state: { ...state, speed: 0 }, out: [{ t: 'error', message: 'Besvara eller hoppa över reflektionen efter krisen först.' }] };
      const s = { ...state, speed: msg.daysPerMinute }; return { state: s, out: snap(s) };
    }
    case 'continue': { if (!state.world) return { state, out: [] }; if (state.world.status === 'slut') return { state, out: [{ t: 'error', message: 'Klassrumsspelet är slut och kan inte fortsätta. Ladda ner resultatet och lämna in det.' }] }; const s = { ...state, world: logged(state.world, continueGame(state.world), { type: 'continue' }) }; return { state: s, out: snap(s) }; }
    case 'endTurn': {
      if (!state.world?.hotseat) return { state, out: [{ t: 'error', message: 'Turordning finns bara när flera spelar vid samma dator.' }] };
      if (state.world.dilemmas.some((d) => (d.owner ?? HUMAN_ID) === actor)) return { state, out: [{ t: 'error', message: 'Gör ditt val i dilemmat först.' }] };
      const s = { ...state, world: endTurn(state.world), chainFor: null };
      return { state: s, out: snap(s) };
    }
    case 'chain': { const s = { ...state, chainFor: msg.underlying }; return { state: s, out: snap(s) }; }
    case 'result': {
      if (!state.world?.config.classroom) return { state, out: [{ t: 'error', message: 'Resultatfiler finns bara i klassrumsspel.' }] };
      return { state, out: [{ t: 'result', file: buildResult(state.world) }] };
    }
    case 'verify': {
      const f = msg.file as ResultFile;
      let result: VerifyResult;
      try { result = verifyResult(f, msg.code, state.seeds, msg.modHash); } catch (e) {
        result = { status: 'ogiltig', player: '?', wealthSEK: 0, vsIndex: 0, karma: 0, heatStage: 0, trades: 0, grade: null, reason: `Filen kunde inte kontrolleras: ${e instanceof Error ? e.message : String(e)}` };
      }
      return { state, out: [{ t: 'verified', index: msg.index, result }] };
    }
    case 'kick':
    case 'lock': return { state, out: [{ t: 'error', message: 'Finns bara i ett spelrum.' }] };
    case 'getWorld': return { state, out: state.world ? [{ t: 'world', world: state.world }] : [] };
    case 'action': {
      if (!state.world) return { state, out: [{ t: 'error', message: 'Inget spel är igång.' }] };
      const auth = authorize(state.world, withActor(msg.a, actor));
      if ('error' in auth) return { state, out: [{ t: 'error', message: auth.error }] };
      const a = auth.a;
      const r = applyAction(state.world, a);
      if (r.error) return { state, out: [{ t: 'error', message: r.error }] };
      const s = { ...state, world: logged(state.world, r.world, a) };
      return { state: s, out: snap(s) };
    }
    case 'subtick': {
      // Hastighet = börsdagar per minut; en dag är 60 000 / hastighet ms.
      if (!state.world || state.speed === 0 || state.world.status !== 'pågår') return { state, out: [] };
      if (atLimit(state, state.world) && !state.world.intraday) { const s0 = { ...state, speed: 0 as Speed }; return { state: s0, out: snap(s0) }; }
      let w = state.world;
      let df = (msg.dt * state.speed) / 60000;
      for (let guard = 0; df > 1e-12 && guard < 100 && w.status === 'pågår'; guard++) {
        if (!w.intraday && atLimit(state, w)) break;
        if (!w.intraday) { w = startDay(w); if (!w.intraday) break; if (w.dilemmas.length && !isMultiplayer(w)) break; }
        const step = Math.min(df, 1 - w.intraday!.f);
        w = advanceIntraday(w, step);
        df -= step;
        // Kurslarm prövas mot stängningskursen (samma vid omspelning av klassrumsspel).
        if (w.intraday!.f >= 1 - 1e-12) w = checkAlerts(finishDay(w));
      }
      // Ett avslutat klassrumsspel stannar efter stängning, oavsett hastighet.
      if (w.status === 'slut' && w.intraday) w = checkAlerts(finishDay(w));
      // Ett etiskt dilemma eller en ny reflektion efter en kris pausar spelet.
      const openRefl = (x: World) => learningOf(x, HUMAN_ID).reflections.filter((r) => r.answers === undefined).length;
      // Ett räntebesked från Riksbanken som ändrar räntan eller överraskar pausar också.
      const seDecision = (x: World) => x.centralBanks?.find((b) => b.country === 'SE')?.lastDecision;
      const d1 = seDecision(w);
      const rateNews = !!d1 && d1.day !== seDecision(state.world)?.day && (d1.surprise !== 0 || d1.rate !== state.world.macro.perCountry.SE.policyRate);
      // I flerspelare pausar bara spelets slut: dilemman har en tidsfrist, och värden styr tiden.
      const pause = w.status !== 'pågår' || (atLimit(state, w) && !w.intraday) || (!isMultiplayer(w) && (w.dilemmas.length > 0 || openRefl(w) > openRefl(state.world) || rateNews));
      const s = { ...state, world: w, speed: pause ? (0 as Speed) : state.speed };
      return { state: s, out: snap(s) };
    }
    case 'tick':
    case 'skipQuarter':
    case 'skipYear': {
      if (!state.world) return { state, out: [] };
      if (state.world.dilemmas?.length && !isMultiplayer(state.world)) return { state, out: [{ t: 'error', message: 'Gör ditt val i dilemmat först.' }] };
      let w = checkAlerts(finishDay(state.world));
      const days = msg.t === 'skipQuarter' ? 63 : msg.t === 'skipYear' ? 252 : msg.days;
      // Kurslarm prövas mot stängningen efter varje dag (inte i förväg när dagen börjar).
      for (let i = 0; i < days && w.status === 'pågår' && !atLimit(state, w); i++) w = checkAlerts(stepDay(w));
      const s = { ...state, world: w, speed: w.status === 'pågår' && !atLimit(state, w) ? state.speed : (0 as Speed) };
      return { state: s, out: snap(s) };
    }
    case 'company': {
      if (!state.world) return { state, out: [] };
      const d = companyDetail(state.world, msg.id, actor ?? HUMAN_ID);
      return { state, out: d ? [{ t: 'companyDetail', detail: d }] : [] };
    }
  }
}
export { totalShares };
