import type { Account, AccountType, CompanyState, ListName, MacroState, OrderResult, Position } from './types';
import { toSEK } from './money';
import { totalShares } from './company';
import { iskTax, SE_PERSONAL_TAX } from '../data/rules';

export const COURTAGE_RATE = 0.0005;
export const COURTAGE_MIN = 39;
export const SHORT_FEE_YEARLY = 0.02;
const SPREAD: Record<ListName, number> = { Large: 0.0005, Mid: 0.001, Small: 0.002, FirstNorth: 0.005, Growth: 0.005 };
const MAX_LTV: Record<ListName, number> = { Large: 0.5, Mid: 0.3, Small: 0.3, FirstNorth: 0, Growth: 0 };

export const maxLtvFor = (list: ListName) => MAX_LTV[list];
export const isShortable = (c: CompanyState) => c.list !== 'FirstNorth' && c.list !== 'Growth';

export function newAccount(id: string, ownerId: string, type: AccountType, cashSEK: number): Account {
  return { id, ownerId, type, cashSEK, loanSEK: 0, positions: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [] };
}

const fee = (valueSEK: number) => Math.max(COURTAGE_MIN, valueSEK * COURTAGE_RATE);
const fail = (error: string): OrderResult => ({ ok: false, filledQty: 0, avgPrice: 0, fee: 0, error });

/**
 * Lägg en marknadsorder. qty > 0 köp, qty < 0 sälj/blanka.
 * `filledToday` = andel av bolagets aktier som redan handlats idag (likviditetstak).
 * Returnerar nytt konto, resultat och orderflöde (andel av aktierna, med tecken).
 */
export function placeOrder(acc: Account, c: CompanyState, cls: string, qty: number, m: MacroState, filledToday: number): { acc: Account; result: OrderResult; flow: number } {
  const none = (error: string) => ({ acc, result: fail(error), flow: 0 });
  if (c.status !== 'listed') return none(`${c.name} är inte längre noterat.`);
  const sc = c.shareClasses.find((s) => s.cls === cls);
  if (!sc || !sc.listed) return none(`Aktieslaget ${cls} handlas inte för ${c.name}.`);
  if (!Number.isInteger(qty) || qty === 0) return none('Ange ett helt antal aktier.');
  const pos = acc.positions.find((p) => p.companyId === c.id && p.cls === cls);
  const held = pos?.qty ?? 0;
  if (qty < 0 && held + qty < 0) {
    if (acc.type === 'ISK') return none('Blankning är inte tillåten på ISK.');
    if (!isShortable(c)) return none(`${c.name} går inte att blanka (inga aktielån på tillväxtlistor).`);
  }
  const shares = totalShares(c);
  const cap = Math.max(0, Math.floor(c.dailyLiquidity * shares - filledToday * shares));
  const filled = Math.sign(qty) * Math.min(Math.abs(qty), cap);
  if (filled === 0) return none(`Ingen mer likviditet i ${c.name} idag. Försök igen nästa börsdag.`);
  const impact = (Math.abs(filled) / shares / c.dailyLiquidity) * 0.01 / 2 + SPREAD[c.list] / 2;
  const avgPrice = c.price * (1 + Math.sign(filled) * impact);
  const valueSEK = toSEK(avgPrice * Math.abs(filled), c.currency, m);
  const f = fee(valueSEK);
  if (filled > 0 && valueSEK + f > acc.cashSEK) return none(`Otillräcklig täckning: ordern kostar ${Math.round(valueSEK + f).toLocaleString('sv-SE')} kr men du har ${Math.round(acc.cashSEK).toLocaleString('sv-SE')} kr.`);
  const pxSEK = valueSEK / Math.abs(filled);
  let realized = 0;
  let newQty = held + filled;
  let avgCost = pos?.avgCost ?? pxSEK;
  if (held === 0 || Math.sign(held) === Math.sign(filled)) {
    avgCost = held === 0 ? pxSEK : (avgCost * Math.abs(held) + pxSEK * Math.abs(filled)) / Math.abs(newQty);
  } else {
    const closing = Math.min(Math.abs(held), Math.abs(filled));
    realized = (pxSEK - avgCost) * closing * Math.sign(held);
    if (Math.abs(filled) > Math.abs(held)) avgCost = pxSEK; // vänder position
  }
  const positions: Position[] = acc.positions.filter((p) => p !== pos);
  if (newQty !== 0) positions.push({ companyId: c.id, cls, qty: newQty, avgCost });
  const cashSEK = acc.cashSEK - Math.sign(filled) * valueSEK - f;
  const next: Account = { ...acc, positions, cashSEK, realizedGainsYTD: acc.realizedGainsYTD + realized };
  return { acc: next, result: { ok: true, filledQty: filled, avgPrice, fee: f }, flow: filled / shares };
}

const byId = (companies: CompanyState[]) => new Map(companies.map((c) => [c.id, c]));

export function portfolioValueSEK(acc: Account, companies: CompanyState[], m: MacroState): number {
  const map = byId(companies);
  let v = acc.cashSEK - acc.loanSEK;
  for (const p of acc.positions) {
    const c = map.get(p.companyId);
    if (c) v += toSEK(p.qty * c.price, c.currency, m);
  }
  return v;
}

/** Belåningsstatus: nettoskuld (lån + blankningar − kassa) mot belåningsvärdet av långa innehav. */
export function marginStatus(acc: Account, companies: CompanyState[], m: MacroState): { ltv: number; maxLtv: number; call: boolean; netDebt: number; allowed: number } {
  const map = byId(companies);
  let longValue = 0, allowed = 0, shortValue = 0;
  for (const p of acc.positions) {
    const c = map.get(p.companyId);
    if (!c) continue;
    const v = toSEK(Math.abs(p.qty) * c.price, c.currency, m);
    if (p.qty > 0) { longValue += v; allowed += v * MAX_LTV[c.list]; } else shortValue += v;
  }
  // Blankningar kräver 50 % säkerhet utöver likviden från blankningen.
  const netDebt = acc.loanSEK + shortValue * 1.5 - acc.cashSEK;
  const ltv = longValue > 0 ? Math.max(0, netDebt) / longValue : netDebt > 0 ? Infinity : 0;
  const maxLtv = longValue > 0 ? allowed / longValue : 0;
  return { ltv, maxLtv, call: netDebt > allowed + 1e-6, netDebt, allowed };
}

/** Tvångsförsäljning: säljer innehav (mest likvida först) och betalar lån tills marginalkravet är uppfyllt. */
export function forceLiquidate(acc: Account, companies: CompanyState[], m: MacroState): Account {
  const map = byId(companies);
  let a: Account = { ...acc, positions: acc.positions.map((p) => ({ ...p })) };
  const repay = () => { const r = Math.min(a.loanSEK, Math.max(0, a.cashSEK)); a = { ...a, loanSEK: a.loanSEK - r, cashSEK: a.cashSEK - r }; };
  repay();
  // Stäng blankningar först (köp tillbaka), sedan sälj långa innehav i storleksordning.
  const order = [...a.positions].sort((x, y) => (x.qty < 0 ? -1 : 1) - (y.qty < 0 ? -1 : 1) || Math.abs(y.qty) - Math.abs(x.qty));
  for (const p of order) {
    if (!marginStatus(a, companies, m).call) break;
    const c = map.get(p.companyId);
    if (!c) continue;
    const pxSEK = toSEK(c.price, c.currency, m);
    const valueSEK = Math.abs(p.qty) * pxSEK;
    const realized = (pxSEK - p.avgCost) * p.qty;
    a = {
      ...a,
      cashSEK: a.cashSEK + (p.qty > 0 ? valueSEK : -valueSEK) - fee(valueSEK),
      positions: a.positions.filter((x) => !(x.companyId === p.companyId && x.cls === p.cls)),
      realizedGainsYTD: a.realizedGainsYTD + realized,
    };
    repay();
  }
  return a;
}

/** Årsskatt i SEK. AF: 30 % på vinster och utdelningar. ISK: schablonskatt på genomsnittligt kapital. */
export function yearEndTax(acc: Account, statslaneranta: number): number {
  if (acc.type === 'ISK') {
    const s = acc.iskCapitalSamples;
    const avg = s.length ? s.reduce((x, y) => x + y, 0) / s.length : 0;
    return iskTax(avg, statslaneranta);
  }
  return Math.max(0, acc.realizedGainsYTD + acc.dividendsYTD) * SE_PERSONAL_TAX.capitalGains;
}
