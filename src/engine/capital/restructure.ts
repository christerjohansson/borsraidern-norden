/** Avknoppning och likvidation av kontrollerade bolag. */
import type { CompanySeed, World } from '../types';
import { initCompany, totalShares } from '../company';
import { toSEK } from '../money';

const scaleBy = (k: number) => (v: number) => v * k;

/** Dela ut en verksamhetsandel som ett nytt bolag; varje aktie i moderbolaget ger en aktie i det nya bolaget. */
export function spinOff(w: World, companyId: string, share: number, name: string): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId)!;
  if (!(share >= 0.1 && share <= 0.5)) return { world: w, error: 'Knoppa av mellan 10 och 50 % av verksamheten.' };
  if (w.ipos.some((i) => i.companyId === c.id && i.status === 'öppen')) return { world: w, error: 'En börsintroduktion pågår. Vänta tills den är klar.' };
  const nm = name.trim() || `${c.name} Spin`;
  if (w.companies.some((x) => x.name === nm)) return { world: w, error: 'Det finns redan ett bolag med det namnet.' };
  const N = totalShares(c);
  const capLocal = N * c.price * share;
  const seed: CompanySeed = {
    id: `${c.id}-spin-${w.day}-${w.nextId}`, name: nm, ticker: nm.replace(/[^A-Za-zÅÄÖåäö]/g, '').slice(0, 5).toUpperCase() || 'SPIN', country: c.country, list: c.list, sector: c.sector, currency: c.currency,
    shareClasses: [{ cls: 'B', shares: N, votesPerShare: 1, listed: true }], marketCap: capLocal, revenue: c.ttmRevenue * share, ebit: c.ttmEbit * share, netDebt: (c.debt - c.cash) * share, dividendPerShare: 0, dataQuality: 'fiktiv',
  };
  const spin = { ...initCompany(seed), status: c.status === 'listed' ? ('listed' as const) : ('delisted' as const), controllerId: c.controllerId, cash: c.cash * share, debt: c.debt * share, equity: c.equity * share };
  const k = 1 - share, s = scaleBy(k);
  const parent = {
    ...c, price: c.price * k, history: c.history.map(s), revenue: s(c.revenue), ebit: s(c.ebit), ttmRevenue: s(c.ttmRevenue), ttmEbit: s(c.ttmEbit), ttmNetIncome: s(c.ttmNetIncome),
    cash: s(c.cash), debt: s(c.debt), equity: s(c.equity), marketCap: s(c.marketCap), netDebt: s(c.netDebt), rdStock: s(c.rdStock), brandStock: s(c.brandStock),
  };
  const accounts = w.accounts.map((a) => {
    const mine = a.positions.filter((p) => p.companyId === c.id);
    if (!mine.length) return a;
    const qty = mine.reduce((x, p) => x + p.qty, 0);
    const cost = mine.reduce((x, p) => x + p.qty * p.avgCost, 0);
    return {
      ...a,
      positions: [...a.positions.map((p) => (p.companyId === c.id ? { ...p, avgCost: p.avgCost * k } : p)), ...(qty !== 0 ? [{ companyId: spin.id, cls: 'B', qty, avgCost: (cost * share) / qty }] : [])],
    };
  });
  const it = w.intraday;
  return {
    world: {
      ...w, nextId: w.nextId + 1, accounts,
      companies: [...w.companies.map((x) => (x.id === c.id ? parent : x)), spin],
      intraday: it ? { ...it, from: { ...it.from, [c.id]: (it.from[c.id] ?? 0) * k }, to: { ...it.to, [c.id]: (it.to[c.id] ?? 0) * k } } : it,
      news: [...w.news, { day: w.day, title: `${c.name} knoppar av ${nm}`, body: `${Math.round(share * 100)} % av verksamheten blir ett eget bolag. Aktieägarna får en aktie i ${nm} per aktie i ${c.name}.`, companyId: c.id, tone: 'neutral' as const }].slice(-500),
    },
  };
}

/** Likvidera bolaget: tillgångar till 85 % av bokfört värde, skulden betalas och resten delas ut. */
export function liquidate(w: World, companyId: string): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId)!;
  const invest = c.investAccountId ? w.accounts.find((a) => a.id === c.investAccountId) : undefined;
  if (invest && (invest.positions.length || (invest.derivs ?? []).length)) return { world: w, error: 'Sälj innehaven på bolagets investeringskonto först.' };
  if (w.ipos.some((i) => i.companyId === c.id && i.status === 'öppen')) return { world: w, error: 'En börsintroduktion pågår. Vänta tills den är klar.' };
  const proceeds = 0.85 * Math.max(0, c.equity + c.debt) + (invest ? invest.cashSEK / toSEK(1, c.currency, w.macro) : 0);
  const perShare = Math.max(0, proceeds - c.debt) / totalShares(c);
  const pxSEK = toSEK(perShare, c.currency, w.macro);
  // Obligationsägarna får nominellt belopp ur skuldbetalningen (i proportion om pengarna inte räcker).
  const recovery = c.debt > 0 ? Math.min(1, proceeds / c.debt) : 1;
  const bondIds = new Set(w.bonds.filter((b) => b.issuer === c.id).map((b) => `BND:${b.id}`));
  const accounts = w.accounts.map((a0) => {
    let a = a0;
    const held = (a.derivs ?? []).filter((d) => bondIds.has(d.key));
    if (held.length) {
      const cash = held.reduce((s, d) => s + d.qty * 1000 * recovery, 0);
      const gain = held.reduce((s, d) => s + d.qty * (1000 * recovery - d.avgCost), 0);
      a = { ...a, derivs: a.derivs.filter((d) => !bondIds.has(d.key)), cashSEK: a.cashSEK + cash, realizedGainsYTD: a.realizedGainsYTD + gain };
    }
    if (invest && a.id === invest.id) return { ...a, cashSEK: 0 };
    const mine = a.positions.filter((p) => p.companyId === c.id);
    if (!mine.length) return a;
    const cash = mine.reduce((x, p) => x + p.qty * pxSEK, 0);
    const gain = mine.reduce((x, p) => x + p.qty * (pxSEK - p.avgCost), 0);
    return { ...a, cashSEK: a.cashSEK + cash, realizedGainsYTD: a.realizedGainsYTD + gain, positions: a.positions.filter((p) => p.companyId !== c.id) };
  });
  return {
    world: {
      ...w, accounts, bonds: w.bonds.filter((b) => b.issuer !== c.id),
      companies: w.companies.map((x) => (x.id === c.id ? { ...x, status: 'bankrupt' as const, liquidated: true, price: Math.max(0.01, perShare), cash: 0, debt: 0, equity: 0 } : x)),
      offers: w.offers.map((o) => (o.companyId === c.id && o.status === 'öppen' ? { ...o, status: 'återkallad' as const } : o)),
      news: [...w.news, { day: w.day, title: `${c.name} likvideras`, body: `Aktieägarna får ${perShare.toFixed(2).replace('.', ',')} ${c.currency} per aktie när tillgångarna sålts och skulderna betalats.`, companyId: c.id, tone: 'neutral' as const }].slice(-500),
    },
  };
}
