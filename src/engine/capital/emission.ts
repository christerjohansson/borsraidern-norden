/** Nyemissioner: företrädesemission, riktad emission och räddningsemission. */
import type { Account, World } from '../types';
import { totalShares } from '../company';
import { toSEK } from '../money';

/**
 * Justera bolagets kurs och historik efter en emission (som justerade kurser): historiken skalas med samma faktor
 * så att kursgraf och kedjat index inte tolkar emissionen som ett kursfall.
 */
function adjustPrice(w: World, companyId: string, factor: number, patch: Record<string, unknown>): World {
  const it = w.intraday;
  return {
    ...w,
    companies: w.companies.map((c) => (c.id === companyId ? { ...c, ...patch, price: c.price * factor, history: c.history.map((h) => h * factor) } : c)),
    intraday: it ? { ...it, from: { ...it.from, [companyId]: (it.from[companyId] ?? 0) * factor }, to: { ...it.to, [companyId]: (it.to[companyId] ?? 0) * factor } } : it,
  };
}

/**
 * Företrädesemission: varje aktieslag ökar med samma andel. Ägare med kassa tecknar sin andel; övriga får teckningsrätternas
 * teoretiska värde kontant (rätterna säljs). Blankare ersätter långivaren för rätterna.
 */
export function rightsIssueWorld(w: World, companyId: string, amountLocal: number, discount: number, reason = 'Nyemission'): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || c.status !== 'listed') return { world: w, error: 'Bara noterade bolag kan göra företrädesemission.' };
  if (!(amountLocal > 0) || !(discount >= 0.05 && discount <= 0.6)) return { world: w, error: 'Ange belopp och en rabatt mellan 5 och 60 %.' };
  const N = totalShares(c), P = c.price, price = P * (1 - discount);
  const k = amountLocal / price / N;
  const terp = (P + price * k) / (1 + k);
  const rightPerShare = P - terp;
  const pxSEK = toSEK(price, c.currency, w.macro), rightSEK = toSEK(rightPerShare, c.currency, w.macro);
  let subscribedShares = 0;
  const accounts = w.accounts.map((a0) => {
    let a: Account = a0;
    for (const p of a0.positions) {
      if (p.companyId !== c.id || p.qty === 0) continue;
      if (p.qty < 0) { a = { ...a, cashSEK: a.cashSEK - -p.qty * rightSEK }; continue; }
      const entitled = Math.floor(p.qty * k);
      const cost = entitled * pxSEK;
      if (entitled > 0 && a.cashSEK >= cost) {
        subscribedShares += entitled;
        a = { ...a, cashSEK: a.cashSEK - cost, positions: a.positions.map((x) => (x.companyId === p.companyId && x.cls === p.cls ? { ...x, qty: x.qty + entitled, avgCost: (x.avgCost * x.qty + cost) / (x.qty + entitled) } : x)) };
      } else a = { ...a, cashSEK: a.cashSEK + p.qty * rightSEK, realizedGainsYTD: a.realizedGainsYTD + p.qty * rightSEK };
    }
    return a;
  });
  void subscribedShares;
  const shareClasses = c.shareClasses.map((s) => ({ ...s, shares: Math.round(s.shares * (1 + k)) }));
  let ww = adjustPrice({ ...w, accounts }, c.id, terp / P, { shareClasses, cash: c.cash + amountLocal, equity: c.equity + amountLocal });
  ww = { ...ww, news: [...ww.news, { day: w.day, title: `${reason} i ${c.name}`, body: `${c.name} tar in ${Math.round(amountLocal / 1e6).toLocaleString('sv-SE')} M${c.currency} till ${price.toFixed(2).replace('.', ',')} ${c.currency} per aktie (${Math.round(discount * 100)} % rabatt).`, companyId: c.id, tone: 'neutral' as const }].slice(-500) };
  return { world: ww };
}

/** Riktad emission till ett visst konto (stämmobeslut med två tredjedelar, kontrolleras av anroparen). */
export function directedIssueWorld(w: World, companyId: string, amountLocal: number, toAccountId: string): { world: World; error?: string } {
  const c = w.companies.find((x) => x.id === companyId)!;
  const buyer = w.accounts.find((a) => a.id === toAccountId);
  if (!buyer) return { world: w, error: 'Okänt konto.' };
  if (!(amountLocal > 0)) return { world: w, error: 'Ange ett positivt belopp.' };
  const P = c.price, price = P * 0.95, n = Math.floor(amountLocal / price), N = totalShares(c);
  const cost = toSEK(n * price, c.currency, w.macro);
  if (cost > buyer.cashSEK) return { world: w, error: `Köparen har inte råd: emissionen kostar ${Math.round(cost).toLocaleString('sv-SE')} kr.` };
  const sc = [...c.shareClasses].filter((s) => s.listed).sort((a, b) => b.shares - a.shares)[0] ?? c.shareClasses[0];
  const newPrice = (P * N + price * n) / (N + n);
  const accounts = w.accounts.map((a) => {
    if (a.id !== buyer.id) return a;
    const pos = a.positions.find((p) => p.companyId === c.id && p.cls === sc.cls);
    const pxSEK = cost / n;
    const positions = pos ? a.positions.map((p) => (p === pos ? { ...p, qty: p.qty + n, avgCost: (p.avgCost * p.qty + cost) / (p.qty + n) } : p)) : [...a.positions, { companyId: c.id, cls: sc.cls, qty: n, avgCost: pxSEK }];
    return { ...a, cashSEK: a.cashSEK - cost, positions };
  });
  const shareClasses = c.shareClasses.map((s) => (s.cls === sc.cls ? { ...s, shares: s.shares + n } : s));
  return { world: adjustPrice({ ...w, accounts }, c.id, newPrice / P, { shareClasses, cash: c.cash + n * price, equity: c.equity + n * price }) };
}
