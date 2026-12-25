/** Konkurrensprövning: Konkurrensverket utreder uppköp som ger en hög andel av en bransch i ett land. */
import type { Country, SectorId, World } from '../types';
import type { AntitrustCase } from './types';
import { ultimateOwner } from '../group';
import { createRng, hashStr } from '../rng';
import { totalShares } from '../company';
import { toSEK } from '../money';
import { scheduleIpo } from './ipo';

export const ANTITRUST_LIMIT = 0.4;
export const REVIEW_DAYS = 30;
export const DIVEST_DAYS = 63;
const name = (w: World, id: string) => w.players.find((p) => p.id === id)?.name ?? id;
const news = (w: World, title: string, body: string, companyId: string, tone: 'regel' | 'negativ' | 'positiv' = 'regel'): World => ({ ...w, news: [...w.news, { day: w.day, title, body, companyId, tone }].slice(-500) });

/** Ägarens andel av omsättningen bland bolag i branschen och landet (kontrollerade bolag). */
export function marketShare(w: World, owner: string, sector: SectorId, country: Country): number {
  let mine = 0, all = 0;
  for (const c of w.companies) {
    if (c.sector !== sector || c.country !== country || c.status === 'bankrupt') continue;
    const rev = Math.max(0, toSEK(c.ttmRevenue, c.currency, w.macro));
    all += rev;
    if (c.controllerId && ultimateOwner(w, c.controllerId) === owner) mine += rev;
  }
  return all > 0 ? mine / all : 0;
}

/** Öppna ett ärende om köparen efter affären har mer än 40 % av branschen och redan ägde ett konkurrerande bolag. */
export function openCaseIfNeeded(w: World, owner: string, companyId: string): World {
  if (!w.config.antitrust) return w;
  const c = w.companies.find((x) => x.id === companyId);
  if (!c) return w;
  const rivals = w.companies.some((x) => x.id !== c.id && x.sector === c.sector && x.country === c.country && x.status !== 'bankrupt' && x.controllerId && ultimateOwner(w, x.controllerId) === owner);
  const share = marketShare(w, owner, c.sector, c.country);
  if (!rivals || share <= ANTITRUST_LIMIT) return w;
  if (w.antitrustCases.some((x) => x.companyId === c.id && x.status === 'utreds')) return w;
  const cs: AntitrustCase = { id: `kv-${w.nextId}`, companyId: c.id, bidder: owner, startDay: w.day, decisionDay: w.day + REVIEW_DAYS, share, status: 'utreds' };
  return news({ ...w, nextId: w.nextId + 1, antitrustCases: [...w.antitrustCases, cs] }, `Konkurrensverket utreder ${name(w, owner)}s köp av ${c.name}`,
    `Efter affären skulle ${name(w, owner)} ha ${Math.round(share * 100)} % av branschen i landet. Beslut väntas inom sex veckor.`, c.id);
}

/** Beslut i ett ärende. Förbud ger en frist att sälja ned under 30 %; villkor kräver avyttring av 20 % av verksamheten. */
export function decideCase(w: World, id: string, outcome: 'godkänt' | 'villkor' | 'förbud'): World {
  const cs = w.antitrustCases.find((x) => x.id === id);
  if (!cs || cs.status !== 'utreds') return w;
  const c = w.companies.find((x) => x.id === cs.companyId)!;
  let ww: World = { ...w, antitrustCases: w.antitrustCases.map((x) => (x.id === id ? { ...x, status: outcome, ...(outcome === 'förbud' ? { divestDeadline: w.day + DIVEST_DAYS } : {}) } : x)) };
  if (outcome === 'villkor') {
    const k = 0.8, proceeds = 0.18 * totalShares(c) * c.price;
    ww = { ...ww, companies: ww.companies.map((x) => (x.id === c.id ? { ...x, revenue: x.revenue * k, ebit: x.ebit * k, ttmRevenue: x.ttmRevenue * k, ttmEbit: x.ttmEbit * k, ttmNetIncome: x.ttmNetIncome * k, marketCap: x.marketCap * k, cash: x.cash + proceeds } : x)) };
  }
  const text = { godkänt: 'Affären godkänns utan villkor.', villkor: 'Affären godkänns om 20 % av verksamheten säljs till en konkurrent.', förbud: `Affären förbjuds. ${name(w, cs.bidder)} måste sälja ned under 30 % inom tre månader.` }[outcome];
  return news(ww, `Konkurrensverket: ${outcome === 'förbud' ? 'stopp för' : 'klartecken för'} köpet av ${c.name}`, text, c.id, outcome === 'förbud' ? 'negativ' : 'regel');
}

/** Daglig hantering: beslut när utredningstiden är slut (egen slumpström) och tvångsförsäljning efter förbud. */
export function stepAntitrust(w0: World): World {
  // Avgjorda ärenden äldre än två år rensas.
  let w = w0.antitrustCases.some((c) => c.status !== 'utreds' && c.divestDeadline === undefined && w0.day - c.decisionDay > 504) ? { ...w0, antitrustCases: w0.antitrustCases.filter((c) => c.status === 'utreds' || c.divestDeadline !== undefined || w0.day - c.decisionDay <= 504) } : w0;
  for (const cs of w0.antitrustCases) {
    if (cs.status !== 'utreds' || cs.decisionDay > w.day) continue;
    const r = createRng((w.day * 211 + cs.startDay * 13 + hashStr(cs.companyId)) >>> 0).next();
    const pBlock = Math.min(0.8, Math.max(0.1, (cs.share - ANTITRUST_LIMIT) * 2.5));
    w = decideCase(w, cs.id, r < pBlock ? 'förbud' : r < pBlock + 0.35 ? 'villkor' : 'godkänt');
  }
  return enforceCases(w);
}

/** Efter fristen säljs köparens aktier ned till 29 % (10 % under marknadspris). */
export function enforceCases(w0: World): World {
  let w = w0;
  for (const cs of w0.antitrustCases) {
    if (cs.status !== 'förbud' || cs.divestDeadline === undefined || cs.divestDeadline > w.day) continue;
    const c = w.companies.find((x) => x.id === cs.companyId);
    if (!c) continue;
    const N = totalShares(c);
    const owned = w.accounts.filter((a) => ultimateOwner(w, a.ownerId) === cs.bidder);
    let excess = owned.reduce((s, a) => s + a.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((x, p) => x + p.qty, 0), 0) - Math.floor(N * 0.29);
    if (c.status === 'delisted') {
      // Bolaget är avnoterat: överskottet säljs genom en ny börsintroduktion.
      const seller = owned.filter((a) => a.positions.some((p) => p.companyId === c.id && p.qty > 0)).sort((x, y) => y.positions.filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0) - x.positions.filter((p) => p.companyId === c.id).reduce((s, p) => s + p.qty, 0))[0];
      if (seller && excess > 0 && !w.ipos.some((i) => i.companyId === c.id && i.status === 'öppen')) w = scheduleIpo(w, c.id, excess, seller.id);
      w = { ...w, antitrustCases: w.antitrustCases.map((x) => (x.id === cs.id ? { ...x, divestDeadline: undefined } : x)) };
      w = news(w, `${name(w, cs.bidder)} tvingas notera ${c.name} igen`, 'Konkurrensverkets förbud verkställs genom att 71 % av aktierna säljs i en börsintroduktion.', c.id, 'negativ');
      continue;
    }
    const px = toSEK(c.price * 0.9, c.currency, w.macro);
    const ids = new Set(owned.map((a) => a.id));
    w = {
      ...w,
      accounts: w.accounts.map((a) => {
        if (!ids.has(a.id) || excess <= 0) return a;
        let cash = a.cashSEK, gain = 0;
        const positions = a.positions.map((p) => {
          if (p.companyId !== c.id || p.qty <= 0 || excess <= 0) return p;
          const sell = Math.min(p.qty, excess);
          excess -= sell; cash += sell * px; gain += sell * (px - p.avgCost);
          return { ...p, qty: p.qty - sell };
        }).filter((p) => p.qty !== 0);
        return { ...a, positions, cashSEK: cash, realizedGainsYTD: a.realizedGainsYTD + gain };
      }),
      companies: w.companies.map((x) => (x.id === c.id && x.controllerId && ultimateOwner(w, x.controllerId) === cs.bidder ? { ...x, controllerId: null } : x)),
      antitrustCases: w.antitrustCases.map((x) => (x.id === cs.id ? { ...x, divestDeadline: undefined } : x)),
    };
    w = news(w, `${name(w, cs.bidder)} tvingas sälja aktier i ${c.name}`, 'Konkurrensverkets förbud har verkställts.', c.id, 'negativ');
  }
  return w;
}
