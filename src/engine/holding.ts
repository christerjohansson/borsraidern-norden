import { cleanTitle } from './humans';
import type { Account, World } from './types';
import { RULES } from '../data/rules';

/** 3:12 (förenklat, 2026): grundbelopp 4 inkomstbasbelopp. */
export const GRUNDBELOPP_2026 = 322_400;
export const INKOMSTBASBELOPP_2026 = 80_600;
export const TJANST_TAK = 90 * INKOMSTBASBELOPP_2026;
export const AKTIEKAPITAL = 25_000;
const isCorporate = (a: Account) => a.type === 'HOLDING' || a.type === 'BOLAG';

/** Skatt på utdelning från holdingbolaget till ägaren, givet vad som redan tagits ut i år. */
export function dividendTax312(amountSEK: number, alreadyThisYear: number): number {
  const bands: [number, number][] = [[GRUNDBELOPP_2026, 0.2], [TJANST_TAK, 0.5], [Infinity, 0.3]];
  let tax = 0, from = alreadyThisYear, left = amountSEK;
  for (const [cap, rate] of bands) {
    if (left <= 0) break;
    const room = Math.max(0, cap - from);
    const take = Math.min(room, left);
    tax += take * rate;
    left -= take;
    from += take;
  }
  return tax;
}

/** Bolagsskatt för holding- och koncernkonton på kapitalplaceringsandelar. */
export function corporateInvestTax(acc: Account, rate = RULES.SE.corporateTax): number {
  return isCorporate(acc) ? Math.max(0, acc.taxableYTD) * rate : 0;
}

/** Lägg till skattepliktig vinst/utdelning för ett bolagskonto om innehavet inte är näringsbetingat. */
export function addTaxable(acc: Account, companyId: string, amountSEK: number, naring: boolean | undefined): Account {
  if (!isCorporate(acc) || naring || amountSEK === 0) return acc;
  return { ...acc, taxableYTD: acc.taxableYTD + amountSEK };
}

export function holdingActions(w: World, a: { type: 'foundHolding'; name: string } | { type: 'holdingContribution'; amountSEK: number } | { type: 'holdingDividend'; amountSEK: number }, who = 'p'): { world: World; error?: string } {
  const af = w.accounts.find((x) => x.ownerId === who && x.type === 'AF');
  if (!af) return { world: w, error: 'Du har inget AF-konto.' };
  const h = w.accounts.find((x) => x.ownerId === who && x.type === 'HOLDING');
  const upd = (accs: Account[]) => ({ world: { ...w, accounts: w.accounts.map((x) => accs.find((y) => y.id === x.id) ?? x).concat(accs.filter((y) => !w.accounts.some((x) => x.id === y.id))) } });
  switch (a.type) {
    case 'foundHolding': {
      if (h) return { world: w, error: `Du har redan ett holdingbolag (${h.name}).` };
      const name = cleanTitle(a.name, 'Mitt Holding AB');
      if (af.cashSEK < AKTIEKAPITAL) return { world: w, error: 'Du behöver 25 000 kr i aktiekapital på AF-kontot.' };
      return upd([{ ...af, cashSEK: af.cashSEK - AKTIEKAPITAL }, { id: `${who}-holding`, ownerId: who, type: 'HOLDING', name, cashSEK: AKTIEKAPITAL, loanSEK: 0, positions: [], derivs: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0, ownerDividendYTD: 0 }]);
    }
    case 'holdingContribution': {
      if (!h) return { world: w, error: 'Grunda ett holdingbolag först.' };
      if (!(a.amountSEK > 0) || a.amountSEK > af.cashSEK) return { world: w, error: 'Otillräcklig kassa på AF-kontot för tillskottet.' };
      return upd([{ ...af, cashSEK: af.cashSEK - a.amountSEK }, { ...h, cashSEK: h.cashSEK + a.amountSEK }]);
    }
    case 'holdingDividend': {
      if (!h) return { world: w, error: 'Grunda ett holdingbolag först.' };
      if (!(a.amountSEK > 0) || a.amountSEK > h.cashSEK) return { world: w, error: 'Holdingbolagets kassa räcker inte till utdelningen.' };
      const tax = dividendTax312(a.amountSEK, h.ownerDividendYTD ?? 0);
      return upd([{ ...h, cashSEK: h.cashSEK - a.amountSEK, ownerDividendYTD: (h.ownerDividendYTD ?? 0) + a.amountSEK }, { ...af, cashSEK: af.cashSEK + a.amountSEK - tax }]);
    }
  }
}
