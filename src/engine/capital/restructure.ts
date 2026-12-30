/** Avknoppning och likvidation av kontrollerade bolag. */
import type { CompanySeed, World } from '../types';
import { initCompany, totalShares } from '../company';
import { toSEK } from '../money';
import { voteShare, holdingsFromAccounts } from '../ownership';
import { controllersOf, ultimateOwner } from '../group';
import { createRng, hashStr } from '../rng';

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

/**
 * Sakutdelning (Lex Asea): bolaget delar ut alla sina aktier i ett dotterbolag till sina ägare i proportion till kapitalet.
 * Fria aktieägares del blir fria aktier. Anskaffningsvärdet delas efter marknadsvärde. Ett avnoterat dotterbolag noteras.
 */
export function distributeShares(w: World, parentId: string, subsidiaryId: string): { world: World; error?: string } {
  const p = w.companies.find((x) => x.id === parentId);
  const s = w.companies.find((x) => x.id === subsidiaryId);
  if (!p || !s) return { world: w, error: 'Bolaget finns inte.' };
  const inv = p.investAccountId ? w.accounts.find((a) => a.id === p.investAccountId) : undefined;
  const subPos = inv ? inv.positions.filter((x) => x.companyId === s.id && x.qty > 0) : [];
  const subQty = subPos.reduce((a, x) => a + x.qty, 0);
  if (!inv || subQty === 0) return { world: w, error: `${p.name} äger inga aktier i ${s.name}.` };
  if (s.status === 'bankrupt') return { world: w, error: `${s.name} är i konkurs.` };
  const N = totalShares(p);
  const subPxSEK = toSEK(s.price, s.currency, w.macro);
  const parentPxSEK = toSEK(p.price, p.currency, w.macro);
  const perParentSEK = (subQty / N) * subPxSEK; // värdet av utdelningen per aktie i moderbolaget
  const f = parentPxSEK > 0 ? Math.min(0.95, perParentSEK / parentPxSEK) : 0; // andel av värdet som flyttar till dotterbolaget
  const cls = subPos[0].cls;
  const accounts = w.accounts.map((a) => {
    if (a.id === inv.id) return { ...a, positions: a.positions.filter((x) => x.companyId !== s.id) };
    const mine = a.positions.filter((x) => x.companyId === p.id);
    const q = mine.reduce((x, y) => x + y.qty, 0);
    if (q === 0) return a;
    const got = Math.trunc((q / N) * subQty);
    const cost = mine.reduce((x, y) => x + y.qty * y.avgCost, 0);
    const positions = a.positions.map((x) => (x.companyId === p.id ? { ...x, avgCost: x.avgCost * (1 - f) } : x));
    if (got === 0) return { ...a, positions };
    const ex = positions.find((x) => x.companyId === s.id && x.cls === cls);
    const basis = cost * f;
    return {
      ...a,
      positions: ex ? positions.map((x) => (x === ex ? { ...x, qty: x.qty + got, avgCost: (x.qty * x.avgCost + basis) / (x.qty + got) } : x))
        : [...positions, { companyId: s.id, cls, qty: got, avgCost: basis / got }],
    };
  });
  const k = 1 - f;
  const relist = s.status !== 'listed';
  let ww: World = {
    ...w, accounts,
    companies: w.companies.map((x) => {
      if (x.id === p.id) return { ...x, price: x.price * k, history: x.history.map((v) => v * k), equity: x.equity - fromLocal(perParentSEK * N, x.currency, w) };
      if (x.id === s.id) return { ...x, status: 'listed' as const, controllerId: null, chairId: null };
      return x;
    }),
    news: [...w.news, {
      day: w.day, title: `${p.name} delar ut aktierna i ${s.name}`, companyId: p.id, tone: 'neutral' as const,
      body: `Ägarna i ${p.name} får ${(subQty / N).toFixed(3).replace('.', ',')} aktier i ${s.name} per aktie. Utdelningen är skattefri enligt Lex Asea, och anskaffningsvärdet delas mellan aktierna efter marknadsvärde.`,
    }].slice(-500),
  };
  if (relist) ww = { ...ww, news: [...ww.news, { day: w.day, title: `${s.name} noteras på börsen`, body: `Aktien får en egen kurs efter utdelningen från ${p.name}.`, companyId: s.id, tone: 'positiv' as const }].slice(-500) };
  // Kontrollägaren i dotterbolaget räknas om efter utdelningen.
  const h = holdingsFromAccounts(ww.accounts);
  const cur = ww.companies.find((x) => x.id === s.id)!;
  const major = ww.players.find((pl) => voteShare(h, pl.id, cur, controllersOf(ww)) > 0.5)?.id ?? null;
  return { world: { ...ww, companies: ww.companies.map((x) => (x.id === s.id ? { ...x, controllerId: major } : x)) } };
}

const fromLocal = (sek: number, cur: CompanySeed['currency'], w: World) => sek / toSEK(1, cur, w.macro);

/** En gång om året: en motspelare vars bolag äger ett avnoterat dotterbolag delar ibland ut det till ägarna. */
export function stepAiDistributions(w0: World): World {
  if (w0.day % 252 !== 150) return w0;
  let w = w0;
  for (const c of w0.companies) {
    if (c.status === 'bankrupt' || !c.controllerId || !c.investAccountId) continue;
    const owner = ultimateOwner(w, c.controllerId);
    if (!w.players.some((p) => p.id === owner && p.ai)) continue;
    const inv = w.accounts.find((a) => a.id === c.investAccountId);
    const sub = inv?.positions.map((p) => w.companies.find((x) => x.id === p.companyId)).find((x) => x && x.status === 'delisted');
    if (!sub) continue;
    if (createRng((w.day * 97 + hashStr(c.id)) >>> 0).next() > 0.3) continue;
    const r = distributeShares(w, c.id, sub.id);
    if (!r.error) w = r.world;
  }
  return w;
}
