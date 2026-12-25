/** LBO: uppköp finansierade med förvärvslån som efter tvångsinlösen flyttas ned i målbolaget. */
import type { CompanyState, World } from '../types';
import { totalShares } from '../company';
import { toSEK, fromSEK } from '../money';

/** Förvärvslånet får vara högst 5 × målbolagets rörelseresultat (SEK). */
export const LBO_MULTIPLE = 5;
export const maxLboLoanSEK = (w: World, c: CompanyState) => Math.max(0, LBO_MULTIPLE * toSEK(c.ttmEbit, c.currency, w.macro));

/** Lånebehov för ett bud: kostnaden minus kassan. Fel om lånet blir större än tillåtet. */
export function lboLoanFor(w: World, accountId: string, companyId: string, pricePerShare: number): { loanSEK: number; error?: string } {
  const c = w.companies.find((x) => x.id === companyId)!;
  const acc = w.accounts.find((a) => a.id === accountId)!;
  const own = acc.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((s, p) => s + p.qty, 0);
  const cost = toSEK((totalShares(c) - own) * pricePerShare, c.currency, w.macro);
  const loanSEK = Math.max(0, cost - acc.cashSEK);
  const max = maxLboLoanSEK(w, c);
  if (loanSEK > max + 1e-6) return { loanSEK, error: `Förvärvslånet får vara högst 5 × målbolagets rörelseresultat (${Math.round(max).toLocaleString('sv-SE')} kr), men budet kräver ${Math.round(loanSEK).toLocaleString('sv-SE')} kr.` };
  return { loanSEK };
}

/** Flytta ned förvärvslånet i målbolaget när köparen äger hela bolaget (efter tvångsinlösen). */
export function pushDownDebt(w: World, offerId: string): World {
  const o = w.offers.find((x) => x.id === offerId);
  if (!o || !o.lboLoanSEK || o.lboPushed || o.status !== 'fullföljd') return w;
  const c = w.companies.find((x) => x.id === o.companyId);
  if (!c || c.status !== 'delisted') return w;
  const own = w.accounts.filter((a) => a.ownerId === o.bidder).reduce((s, a) => s + a.positions.filter((p) => p.companyId === c.id && p.qty > 0).reduce((x, p) => x + p.qty, 0), 0);
  if (own < totalShares(c)) return w;
  const loanLocal = fromSEK(o.lboLoanSEK, c.currency, w.macro);
  const acc = w.accounts.find((a) => a.id === o.accountId);
  const repay = Math.min(o.lboLoanSEK, acc?.acquisitionLoanSEK ?? 0);
  return {
    ...w,
    companies: w.companies.map((x) => (x.id === c.id ? { ...x, debt: x.debt + loanLocal, equity: x.equity - loanLocal } : x)),
    accounts: w.accounts.map((a) => (a.id === o.accountId ? { ...a, acquisitionLoanSEK: (a.acquisitionLoanSEK ?? 0) - repay } : a)),
    offers: w.offers.map((x) => (x.id === o.id ? { ...x, lboPushed: true } : x)),
    news: [...w.news, { day: w.day, title: `${c.name} tar över förvärvslånet`, body: `Skulden på ${Math.round(o.lboLoanSEK / 1e6).toLocaleString('sv-SE')} miljoner kronor flyttas ned i bolaget efter uppköpet.`, companyId: c.id, tone: 'neutral' as const }].slice(-500),
  };
}

/**
 * Förvärvslån för bud som inte ledde till ett helägt bolag blir vanliga lån (med marginalkrav).
 * Gäller återkallade, överbjudna och misslyckade bud samt fullföljda bud utan tvångsinlösen.
 */
export function settleLboLoans(w: World): World {
  let ww = w;
  for (const o of w.offers) {
    if (!o.lboLoanSEK || o.lboPushed || o.status === 'öppen') continue;
    const c = ww.companies.find((x) => x.id === o.companyId);
    if (o.status === 'fullföljd' && c?.status === 'delisted') { ww = pushDownDebt(ww, o.id); continue; }
    const amt = o.lboLoanSEK;
    ww = {
      ...ww,
      accounts: ww.accounts.map((a) => {
        if (a.id !== o.accountId) return a;
        const move = Math.min(amt, a.acquisitionLoanSEK ?? 0);
        return { ...a, acquisitionLoanSEK: (a.acquisitionLoanSEK ?? 0) - move, loanSEK: a.loanSEK + move };
      }),
      offers: ww.offers.map((x) => (x.id === o.id ? { ...x, lboPushed: true } : x)),
    };
  }
  return ww;
}
