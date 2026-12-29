/** Sammanläggning av aktier (omvänd split) för pennyaktier. */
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

/** Lägger samman aktierna i ett bolag med faktorn f. Värdet för alla ägare är oförändrat. */
export function applyReverseSplit(w: World, companyId: string, f: number): World {
  const c0 = w.companies.find((x) => x.id === companyId);
  if (!c0 || f <= 1) return w;
  const pxSEK = toSEK(c0.price, c0.currency, w.macro);
  const accounts = w.accounts.map((a) => {
    let cash = a.cashSEK, gains = a.realizedGainsYTD, touched = false;
    const positions = a.positions.map((p) => {
      if (p.companyId !== companyId) return p;
      touched = true;
      const qty = Math.trunc(p.qty / f), rest = p.qty - qty * f;
      // Bråkdelar löses in (eller köps tillbaka för en blankning) till dagens kurs.
      cash += rest * pxSEK;
      gains += rest * (pxSEK - p.avgCost);
      return { ...p, qty, avgCost: p.avgCost * f };
    }).filter((p) => p.companyId !== companyId || p.qty !== 0);
    // Optioner på aktien löses in kontant till marknadsvärdet.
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
      const qty = Math.floor(h.qty / f);
      cashSEK += (h.qty - qty * f) * pxSEK;
      return { ...h, qty };
    });
    return { ...fd, holdings, cashSEK };
  });
  const c: CompanyState = {
    ...c0,
    price: c0.price * f,
    history: c0.history.map((p) => p * f),
    shareClasses: c0.shareClasses.map((s) => ({ ...s, shares: Math.floor(s.shares / f) })),
    highestPaid: Object.fromEntries(Object.entries(c0.highestPaid).map(([k, v]) => [k, { ...v, price: v.price * f }])),
    dividendPerShare: c0.dividendPerShare * f,
    lastReport: scaleReport(c0.lastReport, f),
    ...(c0.pendingReport ? { pendingReport: { ...c0.pendingReport, report: scaleReport(c0.pendingReport.report, f)! } } : {}),
    belowOneDays: 0,
  };
  const it = w.intraday;
  // Varje människas kurslarm och affärslogg räknas om till de nya aktierna.
  const players = w.players.map((p) => (p.learning ? { ...p, learning: {
    ...p.learning,
    alerts: p.learning.alerts.map((al) => (al.companyId === companyId ? { ...al, price: al.price * f } : al)),
    trades: p.learning.trades.map((t) => (t.companyId === companyId ? { ...t, qty: t.qty / f, price: t.price * f, avgCost: t.avgCost * f } : t)),
  } } : p));
  return {
    ...w,
    players,
    accounts, funds,
    companies: w.companies.map((x) => (x.id === companyId ? c : x)),
    offers: w.offers.map((o) => (o.companyId === companyId ? { ...o, pricePerShare: o.pricePerShare * f } : o)),
    bonds: w.bonds.map((b) => (b.issuer === companyId && b.convertPrice ? { ...b, convertPrice: b.convertPrice * f } : b)),
    intraday: it && it.to[companyId] !== undefined ? { ...it, from: { ...it.from, [companyId]: it.from[companyId] * f }, to: { ...it.to, [companyId]: it.to[companyId] * f } } : it,
    news: [...w.news, {
      day: w.day, title: `${c0.name} lägger samman aktierna 1:${f}`,
      body: `Kursen har legat under pennyaktiegränsen i ${BELOW_ONE_DAYS} börsdagar. Var ${f}:e aktie blir en, och kursen multipliceras med ${f}. Värdet på innehaven är detsamma.`,
      companyId, tone: 'regel' as const, image: 'sammanlaggning',
    }].slice(-500),
  };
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
