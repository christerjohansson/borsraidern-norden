/** Sammanläggning av pennyaktier och split av aktier med hög kurs. */
import type { CompanyState, Currency, World } from './types';
import { toSEK } from './money';
import { parseOptionKey, optionValueSEK } from './instruments/options';
import { OPTION_CONTRACT } from './instruments/trading';

/** Börsdagar under 1 kr innan bolaget lägger samman aktierna. */
export const BELOW_ONE_DAYS = 21;

/** Pennyaktiegräns i bolagets valuta: en krona, tio eurocent, en isländsk krona. */
export const PENNY_LIMIT: Record<Currency, number> = { SEK: 1, NOK: 1, DKK: 1, EUR: 0.1, ISK: 1 };

/** Faktor efter kursen i förhållande till gränsen: 1:10 från en tiondel, 1:100 från en hundradel, annars 1:1000. */
export function reverseSplitFactor(priceVsLimit: number): 10 | 100 | 1000 {
  return priceVsLimit >= 0.1 ? 10 : priceVsLimit >= 0.01 ? 100 : 1000;
}

const scaleReport = <T extends { eps: number; dividendPerShare: number }>(r: T | undefined, f: number): T | undefined =>
  r ? { ...r, eps: r.eps * f, dividendPerShare: r.dividendPerShare * f } : r;

/**
 * Räknar om aktierna i ett bolag: varje gammal aktie blir `ratio` nya (10 vid split 1:10, 0,1 vid sammanläggning 10:1).
 * Värdet för alla ägare är oförändrat; bråkdelar löses in kontant och optioner på aktien löses in till marknadsvärdet.
 */
export function rescaleShares(w: World, companyId: string, ratio: number, item: { title: string; body: string; image?: string }): World {
  const c0 = w.companies.find((x) => x.id === companyId);
  if (!c0 || !(ratio > 0) || ratio === 1) return w;
  const k = 1 / ratio; // kursfaktor
  const pxSEK = toSEK(c0.price, c0.currency, w.macro);
  const accounts = w.accounts.map((a) => {
    let cash = a.cashSEK, gains = a.realizedGainsYTD, touched = false;
    const positions = a.positions.map((p) => {
      if (p.companyId !== companyId) return p;
      touched = true;
      const qty = Math.trunc(Math.round(p.qty * ratio * 1e6) / 1e6), rest = p.qty - qty / ratio;
      // Bråkdelar löses in (eller köps tillbaka för en blankning) till dagens kurs.
      cash += rest * pxSEK;
      gains += rest * (pxSEK - p.avgCost);
      return { ...p, qty, avgCost: p.avgCost * k };
    }).filter((p) => p.companyId !== companyId || p.qty !== 0);
    const derivs = (a.derivs ?? []).filter((d) => {
      if (d.kind !== 'option' || parseOptionKey(d.key)?.underlying !== companyId) return true;
      touched = true;
      const v = d.qty * optionValueSEK(w, d.key) * OPTION_CONTRACT;
      cash += v;
      gains += v - d.qty * d.avgCost * OPTION_CONTRACT;
      return false;
    });
    return touched ? { ...a, cashSEK: cash, realizedGainsYTD: gains, positions, derivs } : a;
  });
  const funds = w.funds.map((fd) => {
    if (!fd.holdings.some((h) => h.companyId === companyId)) return fd;
    let cashSEK = fd.cashSEK;
    const holdings = fd.holdings.map((h) => {
      if (h.companyId !== companyId) return h;
      const qty = Math.floor(Math.round(h.qty * ratio * 1e6) / 1e6);
      cashSEK += (h.qty - qty / ratio) * pxSEK;
      return { ...h, qty };
    });
    return { ...fd, holdings, cashSEK };
  });
  const c: CompanyState = {
    ...c0,
    price: c0.price * k,
    history: c0.history.map((p) => p * k),
    shareClasses: c0.shareClasses.map((s) => ({ ...s, shares: Math.floor(Math.round(s.shares * ratio * 1e6) / 1e6) })),
    highestPaid: Object.fromEntries(Object.entries(c0.highestPaid).map(([id, v]) => [id, { ...v, price: v.price * k }])),
    dividendPerShare: c0.dividendPerShare * k,
    lastReport: scaleReport(c0.lastReport, k),
    ...(c0.pendingReport ? { pendingReport: { ...c0.pendingReport, report: scaleReport(c0.pendingReport.report, k)! } } : {}),
    belowOneDays: 0,
    aboveLimitDays: 0,
    ...(c0.splitBase !== undefined ? { splitBase: c0.splitBase * k } : {}),
  };
  const it = w.intraday;
  // Varje människas kurslarm och affärslogg räknas om till de nya aktierna.
  const players = w.players.map((p) => (p.learning ? { ...p, learning: {
    ...p.learning,
    alerts: p.learning.alerts.map((al) => (al.companyId === companyId ? { ...al, price: al.price * k } : al)),
    trades: p.learning.trades.map((t) => (t.companyId === companyId ? { ...t, qty: t.qty * ratio, price: t.price * k, avgCost: t.avgCost * k } : t)),
  } } : p));
  return {
    ...w,
    players,
    accounts, funds,
    companies: w.companies.map((x) => (x.id === companyId ? c : x)),
    offers: w.offers.map((o) => (o.companyId === companyId ? { ...o, pricePerShare: o.pricePerShare * k } : o)),
    bonds: w.bonds.map((b) => (b.issuer === companyId && b.convertPrice ? { ...b, convertPrice: b.convertPrice * k } : b)),
    intraday: it && it.to[companyId] !== undefined ? { ...it, from: { ...it.from, [companyId]: it.from[companyId] * k }, to: { ...it.to, [companyId]: it.to[companyId] * k } } : it,
    news: [...w.news, { day: w.day, title: item.title, body: item.body, companyId, tone: 'regel' as const, ...(item.image ? { image: item.image } : {}) }].slice(-500),
  };
}

/** Lägger samman aktierna i ett bolag med faktorn f. Värdet för alla ägare är oförändrat. */
export function applyReverseSplit(w: World, companyId: string, f: number): World {
  const c0 = w.companies.find((x) => x.id === companyId);
  if (!c0 || f <= 1) return w;
  return rescaleShares(w, companyId, 1 / f, {
    title: `${c0.name} lägger samman aktierna 1:${f}`,
    body: `Kursen har legat under pennyaktiegränsen i ${BELOW_ONE_DAYS} börsdagar. Var ${f}:e aktie blir en, och kursen multipliceras med ${f}. Värdet på innehaven är detsamma.`,
    image: 'sammanlaggning',
  });
}

/** Gräns för en hög kurs i bolagets valuta: över den delar bolaget upp aktierna. */
export const HIGH_LIMIT: Record<Currency, number> = { SEK: 1000, NOK: 1000, DKK: 1000, EUR: 100, ISK: 10000 };
/** Kursen måste ha stigit så här mycket sedan utgångskursen innan bolaget splittar. */
export const SPLIT_RISE = 2;
/** Börsdagar över gränsen innan bolaget splittar aktierna. */
export const ABOVE_LIMIT_DAYS = 21;
/** Antal nya aktier per gammal efter kursen i förhållande till gränsen. */
export function splitFactor(priceVsLimit: number): 2 | 5 | 10 {
  return priceVsLimit >= 5 ? 10 : priceVsLimit >= 2 ? 5 : 2;
}

/** Delar upp aktierna: varje aktie blir n nya och kursen delas med n. Värdet för alla ägare är oförändrat. */
export function applySplit(w: World, companyId: string, n: number): World {
  const c0 = w.companies.find((x) => x.id === companyId);
  if (!c0 || n <= 1) return w;
  return rescaleShares(w, companyId, n, {
    title: `${c0.name} delar upp aktierna 1:${n}`,
    body: `Kursen har legat över ${HIGH_LIMIT[c0.currency].toLocaleString('sv-SE')} ${c0.currency} i ${ABOVE_LIMIT_DAYS} börsdagar. Varje aktie blir ${n} nya, och kursen delas med ${n}. Värdet på innehaven är detsamma, men aktien blir lättare att handla i små poster.`,
  });
}

/** Dagligt steg: räknar dagar över gränsen och splittar efter 21 dagar. */
export function checkSplits(w0: World): World {
  let w = w0;
  const due: { id: string; n: number }[] = [];
  const companies = w0.companies.map((c0) => {
    if (c0.status !== 'listed') return c0;
    // Utgångskursen sätts första gången; bolag som redan har en hög kurs (som många danska) splittar inte förrän kursen har fördubblats.
    const c = c0.splitBase === undefined ? { ...c0, splitBase: c0.price } : c0;
    const px = c.price / HIGH_LIMIT[c.currency];
    const high = px >= 1 && c.price >= SPLIT_RISE * c.splitBase!;
    const days = high ? (c.aboveLimitDays ?? 0) + 1 : 0;
    if (days >= ABOVE_LIMIT_DAYS) due.push({ id: c.id, n: splitFactor(px) });
    return days === (c.aboveLimitDays ?? 0) ? c : { ...c, aboveLimitDays: days };
  });
  w = { ...w, companies };
  for (const d of due) w = applySplit(w, d.id, d.n);
  return w;
}

/** Dagligt steg: räknar dagar under 1 kr och lägger samman aktierna efter 21 dagar. */
export function checkReverseSplits(w0: World): World {
  let w = w0;
  const due: { id: string; f: number }[] = [];
  const companies = w0.companies.map((c) => {
    if (c.status !== 'listed') return c;
    const px = c.price / PENNY_LIMIT[c.currency];
    const days = px < 1 ? (c.belowOneDays ?? 0) + 1 : 0;
    if (days >= BELOW_ONE_DAYS) due.push({ id: c.id, f: reverseSplitFactor(px) });
    return days === (c.belowOneDays ?? 0) ? c : { ...c, belowOneDays: days };
  });
  w = { ...w, companies };
  for (const d of due) w = applyReverseSplit(w, d.id, d.f);
  return w;
}
