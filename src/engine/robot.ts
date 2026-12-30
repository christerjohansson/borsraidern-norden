/**
 * Handelsroboten i holdingbolaget. Den handlar för egen räkning inom fasta gränser och är inte
 * högfrekvenshandel: den körs var femte börsdag och gör högst fem affärer per körning.
 */
import type { Account, World } from './types';
import { applyAction, partyVotes } from './world';
import { tradeDeriv } from './instruments/trading';
import { navPerUnitSEK } from './instruments/funds';
import { indexLevel } from './instruments/options';
import { fairValuePerShare } from './pricing';
import { totalShares } from './company';
import { toSEK } from './money';
import { ultimateOwner } from './group';

export type RobotStrategy = 'trend' | 'varde' | 'balans';
export const ROBOT_PRICE = 250_000;
export const ROBOT_FEE = 50_000;
export const ROBOT_EVERY = 5;
export const ROBOT_MAX_TRADES = 5;
export const ROBOT_MAX_PER_COMPANY = 0.1;
export const ROBOT_MAX_STAKE = 0.05;
export const ROBOT_REPORT_EVERY = 21;
const MA_DAYS = 50;
const VALUE_BUY = 0.2;
const VALUE_SELL = 0.05;
const BALANCE = { 'FND:fnd-norden': 0.6, 'FND:fnd-ranta': 0.4 } as const;

export const STRATEGY_NAMES: Record<RobotStrategy, string> = { trend: 'Trendföljaren', varde: 'Värdejägaren', balans: 'Balanseraren' };

export interface RobotTrade { day: number; key: string; qty: number; valueSEK: number; reason: string }
export interface Robot {
  owner: string;
  accountId: string;
  strategy: RobotStrategy;
  cashShare: number;
  stopLoss: number;
  active: boolean;
  startDay: number;
  /** Robotkapitalet: andelen av holdingbolagets kassa när roboten startades eller ändrades. */
  capitalSEK: number;
  /** Robotens egen kassa inom holdingbolaget. */
  cashSEK: number;
  startIndex: number;
  feesPaidSEK: number;
  /** Bolag och fonder som roboten har köpt. */
  managed: string[];
  /** Antal aktier per bolag som roboten själv äger (holdingbolagets övriga aktier rör den inte). */
  held?: Record<string, number>;
  log: RobotTrade[];
  /** Balanseraren: senaste ombalanseringen. */
  lastRebalanceDay?: number;
}

export type RobotAction =
  | { type: 'robot'; op: 'buy'; strategy: RobotStrategy; cashShare: number; stopLoss: number; actor?: string }
  | { type: 'robot'; op: 'settings'; strategy?: RobotStrategy; cashShare?: number; stopLoss?: number; actor?: string }
  | { type: 'robot'; op: 'stop'; actor?: string };

const holdingOf = (w: World, owner: string) => w.accounts.find((a) => a.ownerId === owner && a.type === 'HOLDING');

/** Värdet av det roboten äger, plus robotens kassa. */
export function robotValueSEK(w: World, r: Robot): number {
  const acc = w.accounts.find((a) => a.id === r.accountId);
  return r.cashSEK + (acc ? managedValueSEK(w, acc, r) : 0);
}

function managedValueSEK(w: World, acc: Account, r: Robot): number {
  let v = 0;
  for (const key of r.managed) {
    if (key.startsWith('FND:')) {
      const f = w.funds.find((x) => x.id === key.slice(4));
      const q = acc.derivs?.find((p) => p.key === key)?.qty ?? 0;
      if (f) v += q * navPerUnitSEK(w, f);
    } else {
      const c = w.companies.find((x) => x.id === key);
      if (!c || c.status === 'bankrupt') continue;
      const own = Math.min(r.held?.[key] ?? 0, acc.positions.filter((p) => p.companyId === key).reduce((s, p) => s + p.qty, 0));
      v += toSEK(own * c.price, c.currency, w.macro);
    }
  }
  return v;
}

const check = (cashShare?: number, stopLoss?: number, strategy?: string): string | undefined => {
  if (strategy !== undefined && !(strategy in STRATEGY_NAMES)) return 'Okänd strategi för roboten. Välj Trendföljaren, Värdejägaren eller Balanseraren.';
  if (cashShare !== undefined && !(cashShare >= 0.1 && cashShare <= 1)) return 'Robotens andel av kassan måste vara mellan 10 och 100 %.';
  if (stopLoss !== undefined && !(stopLoss >= 0.05 && stopLoss <= 0.5)) return 'Robotens stoppförlust måste vara mellan 5 och 50 %.';
  return undefined;
};

/** Köp, ändra eller stäng av roboten. */
export function robotAction(w: World, a: RobotAction): { world: World; error?: string } {
  const owner = a.actor ?? 'p';
  const fail = (error: string) => ({ world: w, error });
  const acc = holdingOf(w, owner);
  if (!acc) return fail('Roboten köps av ditt holdingbolag. Starta ett holdingbolag först.');
  const robots = w.robots ?? [];
  const mine = robots.find((r) => r.owner === owner);
  const upd = (r: Robot, accounts = w.accounts): World => ({ ...w, accounts, robots: robots.some((x) => x.owner === owner) ? robots.map((x) => (x.owner === owner ? r : x)) : [...robots, r] });
  if (a.op === 'buy') {
    if (mine) return fail('Holdingbolaget har redan en handelsrobot. Ändra inställningarna i stället.');
    const err = check(a.cashShare, a.stopLoss, a.strategy);
    if (err) return fail(err);
    if (acc.cashSEK < ROBOT_PRICE) return fail(`Roboten kostar ${ROBOT_PRICE.toLocaleString('sv-SE')} kr och holdingbolaget har inte råd.`);
    const cash = acc.cashSEK - ROBOT_PRICE;
    const capital = cash * a.cashShare;
    if (capital < 10_000) return fail('Holdingbolaget har inga pengar kvar att handla för efter köpet. Skjut till pengar först.');
    const r: Robot = { owner, accountId: acc.id, strategy: a.strategy, cashShare: a.cashShare, stopLoss: a.stopLoss, active: true, startDay: w.day, capitalSEK: capital, cashSEK: capital, startIndex: indexLevel(w), feesPaidSEK: 0, managed: [], log: [] };
    return { world: upd(r, w.accounts.map((x) => (x.id === acc.id ? { ...x, cashSEK: cash, taxableYTD: x.taxableYTD - ROBOT_PRICE } : x))) };
  }
  if (!mine) return fail('Holdingbolaget har ingen handelsrobot.');
  if (a.op === 'stop') return { world: upd({ ...mine, active: false }) };
  const err = check(a.cashShare, a.stopLoss, a.strategy);
  if (err) return fail(err);
  let r: Robot = { ...mine, active: true, strategy: a.strategy ?? mine.strategy, stopLoss: a.stopLoss ?? mine.stopLoss };
  if (a.cashShare !== undefined && a.cashShare !== mine.cashShare) {
    // Ny andel: robotkapitalet räknas om mot holdingbolagets kassa och det roboten redan äger.
    const owned = managedValueSEK(w, acc, mine);
    const free = acc.cashSEK - mine.cashSEK;
    const capital = (free + mine.cashSEK + owned) * a.cashShare;
    r = { ...r, cashShare: a.cashShare, capitalSEK: capital, cashSEK: Math.max(0, Math.min(acc.cashSEK, capital - owned)) };
  }
  return { world: upd(r) };
}

/** Hela partens andel av bolagets kapital efter ett köp av `qty` aktier. */
function partyStakeAfter(w: World, owner: string, companyId: string, qty: number): number {
  const c = w.companies.find((x) => x.id === companyId)!;
  const held = w.accounts.filter((a) => ultimateOwner(w, a.ownerId) === owner).reduce((s, a) => s + a.positions.filter((p) => p.companyId === companyId).reduce((t, p) => t + p.qty, 0), 0);
  return (held + qty) / totalShares(c);
}

function runRobot(w0: World, r0: Robot): World {
  let w = w0, r = r0, trades = 0;
  const acc = () => w.accounts.find((a) => a.id === r.accountId)!;
  const record = (key: string, qty: number, valueSEK: number, reason: string) => { r = { ...r, log: [...r.log, { day: w.day, key, qty, valueSEK, reason }].slice(-500) }; trades++; };
  const sellStock = (cid: string, reason: string) => {
    const c = w.companies.find((x) => x.id === cid);
    if (!c || trades >= ROBOT_MAX_TRADES) return;
    const mine = r.held?.[cid] ?? 0;
    const p = acc().positions.find((x) => x.companyId === cid && x.qty > 0);
    const qty = Math.min(mine, p?.qty ?? 0);
    if (!p || qty <= 0) { r = { ...r, managed: r.managed.filter((k) => k !== cid), held: { ...(r.held ?? {}), [cid]: 0 } }; return; }
    const cash0 = acc().cashSEK, q0 = p.qty;
    const res = applyAction(w, { type: 'order', accountId: r.accountId, companyId: cid, cls: p.cls, qty: -qty, actor: r.owner });
    if (res.error) return;
    w = res.world;
    const sold = q0 - (acc().positions.find((x) => x.companyId === cid && x.cls === p.cls)?.qty ?? 0);
    if (sold <= 0) return;
    const got = acc().cashSEK - cash0;
    const left = mine - sold;
    r = { ...r, cashSEK: r.cashSEK + got, held: { ...(r.held ?? {}), [cid]: left }, managed: left > 0 ? r.managed : r.managed.filter((k) => k !== cid) };
    record(cid, -sold, got, reason);
  };
  const buyStock = (cid: string, reason: string) => {
    if (trades >= ROBOT_MAX_TRADES) return;
    const c = w.companies.find((x) => x.id === cid);
    if (!c || c.status !== 'listed') return;
    // Aktier som holdingbolaget redan äger utanför roboten rör roboten inte.
    const outside = acc().positions.filter((p) => p.companyId === cid).reduce((s, p) => s + p.qty, 0) - (r.held?.[cid] ?? 0);
    if (outside !== 0) return;
    const cls = [...c.shareClasses.filter((s) => s.listed)].sort((a, b) => b.shares - a.shares)[0];
    if (!cls) return;
    const px = toSEK(c.price, c.currency, w.macro) * 1.01;
    const owned = toSEK((r.held?.[cid] ?? 0) * c.price, c.currency, w.macro);
    const room = Math.min(ROBOT_MAX_PER_COMPANY * r.capitalSEK - owned, r.cashSEK, acc().cashSEK);
    let qty = Math.floor(room / px);
    // Aldrig 5 % eller mer av ett bolag, räknat på hela partens innehav, så att roboten aldrig behöver flagga.
    const maxQty = Math.floor((ROBOT_MAX_STAKE - 1e-6) * totalShares(c)) - Math.round(partyStakeAfter(w, r.owner, cid, 0) * totalShares(c));
    qty = Math.min(qty, maxQty);
    // Flaggning avgörs av rösterna: håll också partens röstandel under 5 %.
    const votesNow = partyVotes(w, r.owner, c);
    const totalV = c.shareClasses.reduce((s2, k) => s2 + k.shares * k.votesPerShare, 0);
    qty = Math.min(qty, Math.floor(((ROBOT_MAX_STAKE - 1e-6 - votesNow) * totalV) / cls.votesPerShare));
    if (qty <= 0) return;
    const cash0 = acc().cashSEK;
    const res = applyAction(w, { type: 'order', accountId: r.accountId, companyId: cid, cls: cls.cls, qty, actor: r.owner });
    if (res.error) return;
    w = res.world;
    const paid = cash0 - acc().cashSEK;
    const filled = (acc().positions.find((p) => p.companyId === cid && p.cls === cls.cls)?.qty ?? 0) - (r.held?.[cid] ?? 0);
    if (filled <= 0) return;
    r = { ...r, cashSEK: r.cashSEK - paid, managed: r.managed.includes(cid) ? r.managed : [...r.managed, cid], held: { ...(r.held ?? {}), [cid]: (r.held?.[cid] ?? 0) + filled } };
    record(cid, filled, paid, reason);
  };
  const tradeFund = (key: string, units: number, reason: string) => {
    if (trades >= ROBOT_MAX_TRADES || units === 0) return;
    const cash0 = acc().cashSEK;
    const res = applyAction(w, { type: 'deriv', accountId: r.accountId, key, qty: units, actor: r.owner });
    if (res.error) return;
    w = res.world;
    const delta = acc().cashSEK - cash0;
    r = { ...r, cashSEK: r.cashSEK + delta, managed: r.managed.includes(key) ? r.managed : [...r.managed, key] };
    record(key, units, Math.abs(delta), reason);
  };

  // Stoppförlust gäller alla strategier.
  for (const cid of r.managed.filter((k) => !k.startsWith('FND:'))) {
    const c = w.companies.find((x) => x.id === cid);
    const p = acc().positions.find((x) => x.companyId === cid && x.qty > 0);
    if (c && p && toSEK(c.price, c.currency, w.macro) < p.avgCost * (1 - r.stopLoss)) sellStock(cid, 'stoppförlust');
  }

  const listed = w.companies.filter((c) => c.status === 'listed' && c.history.length >= MA_DAYS);
  if (r.strategy === 'trend') {
    const ma = (h: number[]) => h.slice(-MA_DAYS).reduce((s, x) => s + x, 0) / MA_DAYS;
    for (const cid of r.managed.filter((k) => !k.startsWith('FND:'))) { const c = w.companies.find((x) => x.id === cid); if (c && c.price < ma(c.history)) sellStock(cid, 'under snittet'); }
    const cands = listed.filter((c) => c.price > ma(c.history) && !r.managed.includes(c.id)).sort((a, b) => b.price / ma(b.history) - a.price / ma(a.history));
    for (const c of cands) { if (trades >= ROBOT_MAX_TRADES) break; buyStock(c.id, 'över snittet'); }
  } else if (r.strategy === 'varde') {
    const up = (c: (typeof listed)[number]) => fairValuePerShare(c, w.macro) / c.price - 1;
    const all = w.companies.filter((c) => c.status === 'listed');
    for (const cid of r.managed.filter((k) => !k.startsWith('FND:'))) { const c = w.companies.find((x) => x.id === cid); if (c && up(c) < VALUE_SELL) sellStock(cid, 'uppsidan borta'); }
    const cands = all.filter((c) => up(c) >= VALUE_BUY && !r.managed.includes(c.id)).sort((a, b) => up(b) - up(a));
    for (const c of cands) { if (trades >= ROBOT_MAX_TRADES) break; buyStock(c.id, 'uppsida'); }
  } else if (r.lastRebalanceDay === undefined || w.day - r.lastRebalanceDay >= 63) {
    r = { ...r, lastRebalanceDay: w.day };
    // Balanseraren: 60 % indexfond och 40 % räntefond, ombalansering varje kvartal.
    const total = robotValueSEK(w, r);
    for (const [key, share] of Object.entries(BALANCE)) {
      const f = w.funds.find((x) => x.id === key.slice(4));
      if (!f) continue;
      const nav = navPerUnitSEK(w, f) * 1.01;
      const have = acc().derivs?.find((p) => p.key === key)?.qty ?? 0;
      const want = Math.floor((total * share) / nav);
      const diff = want - have;
      const units = diff > 0 ? Math.min(diff, Math.floor(r.cashSEK / nav)) : diff;
      if (Math.abs(units) * nav > total * 0.02) tradeFund(key, units, 'ombalansering');
    }
  }
  return { ...w, robots: (w.robots ?? []).map((x) => (x.owner === r.owner ? r : x)) };
}

/** Avgift, körning och månadsrapport för alla aktiva robotar. */
export function stepRobots(w0: World): World {
  if (!w0.robots?.length) return w0;
  let w = w0;
  for (const r0 of w0.robots) {
    let r = r0;
    const age = w.day - r.startDay;
    // Årsavgiften dras från holdingbolaget; räcker inte kassan stängs roboten av.
    if (age > 0 && age % 252 === 0) {
      const acc = w.accounts.find((a) => a.id === r.accountId);
      if (!acc || acc.cashSEK < ROBOT_FEE) {
        // Utan pengar till avgiften stängs roboten av; avgiften tas igen nästa år.
        r = { ...r, active: false };
        w = { ...w, robots: w.robots!.map((x) => (x.owner === r.owner ? r : x)), news: [...w.news, { day: w.day, title: 'Roboten har stängts av', body: 'Holdingbolaget hade inte råd med robotens årsavgift.', tone: 'negativ' as const, to: r.owner }].slice(-500) };
        continue;
      }
      const fromRobot = Math.min(r.cashSEK, ROBOT_FEE);
      r = { ...r, feesPaidSEK: r.feesPaidSEK + ROBOT_FEE, cashSEK: r.cashSEK - fromRobot };
      w = { ...w, accounts: w.accounts.map((a) => (a.id === r.accountId ? { ...a, cashSEK: a.cashSEK - ROBOT_FEE, taxableYTD: a.taxableYTD - ROBOT_FEE } : a)), robots: w.robots!.map((x) => (x.owner === r.owner ? r : x)) };
    }
    // Årsavgiften dras även för en avstängd robot, men den handlar och rapporterar inte.
    if (!r.active) continue;
    if (w.day % ROBOT_EVERY === 0) w = runRobot(w, r);
    r = w.robots!.find((x) => x.owner === r0.owner)!;
    if (age > 0 && age % ROBOT_REPORT_EVERY === 0) {
      const ret = r.capitalSEK > 0 ? robotValueSEK(w, r) / r.capitalSEK - 1 : 0;
      const idx = indexLevel(w) / r.startIndex - 1;
      const pc = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1).replace('.', ',')} %`;
      const month = r.log.filter((t) => t.day > w.day - ROBOT_REPORT_EVERY).length;
      w = { ...w, news: [...w.news, { day: w.day, title: `Robotens månadsrapport: ${pc(ret)}`, body: `${STRATEGY_NAMES[r.strategy]} har gått ${pc(ret)} sedan start, mot ${pc(idx)} för Nordenindex. Affärer den senaste månaden: ${month}.`, tone: ret >= idx ? 'positiv' as const : 'negativ' as const, to: r.owner }].slice(-500) };
    }
  }
  return w;
}
