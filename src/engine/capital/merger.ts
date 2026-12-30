/** Fusion genom aktiebyte: målbolagets ägare får aktier i det överlevande bolaget, och båda bolagen läggs ihop. */
import type { Account, CompanyState, World } from '../types';
import { TRADING_DAYS_PER_YEAR } from '../types';
import { totalShares } from '../company';
import { toSEK } from '../money';
import { voteShare, holdingsFromAccounts } from '../ownership';
import { controllersOf, ultimateOwner } from '../group';
import { acceptanceRate, boardRecommends } from '../takeover';
import { openCaseIfNeeded } from './antitrust';
import { reconcileControl } from '../agm';
import { parseOptionKey, optionValueSEK } from '../instruments/options';
import { OPTION_CONTRACT } from '../instruments/trading';
import { createRng, hashStr } from '../rng';

/** Fusionen kräver två tredjedelar av de avgivna rösterna i målbolaget. */
export const MERGE_MAJORITY = 2 / 3;
/** Andel av de fria aktieägarna som röstar på extrastämman om fusionen. */
export const MERGE_ATTENDANCE = 0.6;

/** Premien för målbolagets ägare: värdet av de nya aktierna mot målbolagets kurs. */
export function mergePremium(w: World, acquirer: CompanyState, target: CompanyState, ratio: number): number {
  return (ratio * toSEK(acquirer.price, acquirer.currency, w.macro)) / toSEK(target.price, target.currency, w.macro) - 1;
}

/** Röstningen i målbolaget: aktörens röster säger ja, motspelare säger ja vid minst 25 % premie, fria ägare enligt acceptansen. */
export function mergeVote(w: World, actor: string, acquirerId: string, targetId: string, ratio: number): { yesShare: number; passed: boolean } {
  const a = w.companies.find((x) => x.id === acquirerId)!, t = w.companies.find((x) => x.id === targetId)!;
  const premium = mergePremium(w, a, t, ratio);
  const h = holdingsFromAccounts(w.accounts);
  const ctrl = controllersOf(w);
  const party = ultimateOwner(w, actor);
  let yes = 0, no = 0, held = 0;
  for (const p of w.players) {
    const v = Math.max(0, voteShare(h, p.id, t, ctrl));
    if (v < 1e-9) continue;
    held += v;
    if (p.id === party) yes += v;
    // Andra människor kan inte rösta här, så deras röster räknas som nej; motspelare säger ja vid minst 25 % premie.
    else if (p.isHuman) no += v;
    // Pensionsförvaltaren röstar nej till dyra affärer, där köparen betalar mer än 50 % premie.
    else if (p.ai?.style === 'pensionsförvaltare' && premium > 0.5) no += v;
    else if (premium >= 0.25) yes += v; else no += v;
  }
  const free = Math.max(0, 1 - held) * MERGE_ATTENDANCE;
  const rate = acceptanceRate(premium, boardRecommends(premium), false);
  yes += free * rate;
  no += free * (1 - rate);
  const yesShare = yes / Math.max(yes + no, 1e-9);
  return { yesShare, passed: yesShare >= MERGE_MAJORITY - 1e-9 };
}

const news = (w: World, title: string, body: string, companyId: string): World =>
  ({ ...w, news: [...w.news, { day: w.day, title, body, companyId, tone: 'regel' as const }].slice(-500) });

/** Genomför fusionen om stämman säger ja; annars en nyhet om att den föll. */
export function merge(w0: World, actor: string, acquirerId: string, targetId: string, ratio: number): { world: World; error?: string } {
  const a = w0.companies.find((x) => x.id === acquirerId);
  const t = w0.companies.find((x) => x.id === targetId);
  if (!a || !t) return { world: w0, error: 'Bolaget finns inte.' };
  if (a.id === t.id) return { world: w0, error: 'Ett bolag kan inte fusioneras med sig självt.' };
  if (t.status !== 'listed') return { world: w0, error: `${t.name} är inte noterat.` };
  if (a.status === 'bankrupt') return { world: w0, error: `${a.name} är i konkurs.` };
  if (!(ratio > 0)) return { world: w0, error: 'Ange ett positivt bytesförhållande.' };
  if (w0.offers.some((o) => (o.companyId === t.id || o.companyId === a.id) && o.status === 'öppen')) return { world: w0, error: 'Det finns ett pågående bud på något av bolagen. Vänta tills det är avgjort.' };
  const vote = mergeVote(w0, actor, a.id, t.id, ratio);
  const pct = Math.round(vote.yesShare * 100);
  if (!vote.passed) return { world: news(w0, `Stämman i ${t.name} röstar nej till fusionen med ${a.name}`, `Förslaget fick ${pct} % av de avgivna rösterna. Det krävs två tredjedelar.`, t.id) };

  let w = w0;
  const cls = [...a.shareClasses].filter((s) => s.listed).sort((x, y) => x.votesPerShare - y.votesPerShare)[0] ?? a.shareClasses[a.shareClasses.length - 1];
  const pxA = toSEK(a.price, a.currency, w.macro);
  const pxT = toSEK(t.price, t.currency, w.macro);
  const selfOwner = `company:${a.id}`;
  const selfHeld = w.accounts.filter((x) => x.ownerId === selfOwner).reduce((s, x) => s + x.positions.filter((p) => p.companyId === t.id).reduce((q, p) => q + p.qty, 0), 0);
  const exchange = (acc: Account): Account => {
    // Köparens egna aktier i målbolaget makuleras i stället för att bli egna aktier.
    if (acc.ownerId === selfOwner) return { ...acc, positions: acc.positions.filter((p) => p.companyId !== t.id) };
    const mine = acc.positions.filter((p) => p.companyId === t.id);
    let cash = acc.cashSEK, gains = acc.realizedGainsYTD;
    const derivs = (acc.derivs ?? []).filter((d) => {
      if (d.kind !== 'option' || parseOptionKey(d.key)?.underlying !== t.id) return true;
      const v = d.qty * optionValueSEK(w0, d.key) * OPTION_CONTRACT;
      cash += v; gains += v - d.qty * d.avgCost * OPTION_CONTRACT;
      return false;
    });
    if (!mine.length && derivs.length === (acc.derivs ?? []).length) return acc;
    const qty = mine.reduce((s, p) => s + p.qty, 0);
    const cost = mine.reduce((s, p) => s + p.qty * p.avgCost, 0);
    const newQty = Math.trunc(Math.round(qty * ratio * 1e6) / 1e6);
    // Bråkdelar löses in kontant till målbolagets kurs.
    const rest = qty - newQty / ratio;
    cash += rest * pxT;
    gains += rest * pxT - (qty !== 0 ? (cost * rest) / qty : 0);
    const basis = qty !== 0 ? cost * (1 - rest / qty) : 0;
    let positions = acc.positions.filter((p) => p.companyId !== t.id);
    if (newQty !== 0) {
      const ex = positions.find((p) => p.companyId === a.id && p.cls === cls.cls);
      if (!ex) positions = [...positions, { companyId: a.id, cls: cls.cls, qty: newQty, avgCost: basis / newQty }];
      else if (Math.sign(ex.qty) === Math.sign(newQty)) {
        positions = positions.map((p) => (p === ex ? { ...p, qty: p.qty + newQty, avgCost: (p.qty * p.avgCost + basis) / (p.qty + newQty) } : p));
      } else {
        // Motsatta riktningar nettas: den stängda delen ger realiserad vinst eller förlust.
        const px = basis / newQty;
        const closed = Math.min(Math.abs(ex.qty), Math.abs(newQty)) * Math.sign(ex.qty);
        gains += closed * (px - ex.avgCost);
        const left = ex.qty + newQty;
        positions = positions.map((p) => (p === ex ? { ...p, qty: left, avgCost: Math.sign(left) === Math.sign(ex.qty) ? ex.avgCost : px } : p)).filter((p) => p.qty !== 0);
      }
    }
    return { ...acc, positions, derivs, cashSEK: cash, realizedGainsYTD: gains };
  };
  const issued = Math.floor(Math.max(0, totalShares(t) - selfHeld) * ratio);
  const k = toSEK(1, t.currency, w.macro) / toSEK(1, a.currency, w.macro); // målbolagets valuta → det överlevande bolagets
  const add = (x: number, y: number) => x + y * k;
  const merged: CompanyState = {
    ...a,
    shareClasses: a.shareClasses.map((s) => (s.cls === cls.cls ? { ...s, shares: s.shares + issued } : s)),
    revenue: add(a.revenue, t.revenue), ebit: add(a.ebit, t.ebit), ttmRevenue: add(a.ttmRevenue, t.ttmRevenue), ttmEbit: add(a.ttmEbit, t.ttmEbit), ttmNetIncome: add(a.ttmNetIncome, t.ttmNetIncome),
    cash: add(a.cash, t.cash), debt: add(a.debt, t.debt), equity: add(a.equity, t.equity), rdStock: add(a.rdStock, t.rdStock), brandStock: add(a.brandStock, t.brandStock),
  };
  // Målbolagets investeringskonto följer med till det överlevande bolaget.
  let accounts = w.accounts.map(exchange);
  if (t.investAccountId) {
    const tInv = accounts.find((x) => x.id === t.investAccountId);
    if (tInv && a.investAccountId) {
      const aInv = accounts.find((x) => x.id === a.investAccountId)!;
      accounts = accounts.filter((x) => x.id !== tInv.id).map((x) => (x.id === aInv.id ? { ...x, cashSEK: x.cashSEK + tInv.cashSEK, positions: [...x.positions, ...tInv.positions] } : x));
    } else if (tInv) {
      accounts = accounts.map((x) => (x.id === tInv.id ? { ...x, ownerId: `company:${a.id}`, name: a.name } : x));
      merged.investAccountId = tInv.id;
    }
  }
  const funds = w.funds.map((fd) => (fd.holdings.some((h) => h.companyId === t.id) ? {
    ...fd, holdings: fd.holdings.flatMap((h) => (h.companyId === t.id ? [{ companyId: a.id, cls: cls.cls, qty: h.qty * ratio }] : [h])),
  } : fd));
  w = {
    ...w, accounts, funds,
    companies: w.companies.map((x) => (x.id === a.id ? merged : x.id === t.id ? { ...x, status: 'bankrupt' as const, mergedInto: a.id, controllerId: null, chairId: null, investAccountId: null, cash: 0, debt: 0, equity: 0 } : x)),
    // Konvertibler i målbolaget kan konverteras till det överlevande bolagets aktier enligt bytesförhållandet.
    bonds: w.bonds.map((b) => (b.issuer === t.id ? { ...b, issuer: a.id, convertPrice: b.convertPrice ? toSEK(b.convertPrice / ratio, t.currency, w.macro) / toSEK(1, a.currency, w.macro) : undefined } : b)),
    offers: w.offers.map((o) => (o.companyId === t.id && o.status === 'öppen' ? { ...o, status: 'återkallad' as const } : o)),
    pendingMandatory: w.pendingMandatory.filter((p) => p.companyId !== t.id),
  };
  // Kontrollen och ordförandeposten i det överlevande bolaget efter utspädningen.
  w = reconcileControl(w, a.id);
  w = news(w, `${a.name} och ${t.name} går samman`,
    `Stämman i ${t.name} sa ja med ${pct} % av rösterna. Aktieägarna i ${t.name} får ${ratio.toFixed(3).replace('.', ',')} aktier i ${a.name} per aktie, en premie på ${Math.round(mergePremium(w0, a, t, ratio) * 100)} %. ${t.name} avnoteras.`, a.id);
  w = openCaseIfNeeded(w, ultimateOwner(w, actor), a.id);
  return { world: w };
}

/** En gång om året: en motspelare som styr två noterade bolag i samma bransch och land slår ibland ihop dem. */
export function stepAiMergers(w0: World): World {
  if (w0.day % TRADING_DAYS_PER_YEAR !== 300 % TRADING_DAYS_PER_YEAR) return w0;
  let w = w0;
  for (const p of w0.players.filter((x) => x.ai)) {
    const mine = w.companies.filter((c) => c.status === 'listed' && c.controllerId && ultimateOwner(w, c.controllerId) === p.id);
    const groups = new Map<string, CompanyState[]>();
    for (const c of mine) { const key = `${c.sector}:${c.country}`; groups.set(key, [...(groups.get(key) ?? []), c]); }
    for (const [key, cs] of groups) {
      if (cs.length < 2) continue;
      if (createRng((w.day * 31 + hashStr(p.id + key)) >>> 0).next() > 0.35) continue;
      const [big, small] = [...cs].sort((x, y) => toSEK(y.price * totalShares(y), y.currency, w.macro) - toSEK(x.price * totalShares(x), x.currency, w.macro));
      const ratio = (toSEK(small.price, small.currency, w.macro) * 1.2) / toSEK(big.price, big.currency, w.macro);
      const r = merge(w, p.id, big.id, small.id, ratio);
      if (!r.error) w = r.world;
    }
  }
  return w;
}

