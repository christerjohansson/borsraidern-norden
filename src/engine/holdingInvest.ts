/** Holdingbolaget som investerare: bolagsskatt på instrument och schablonintäkt på fondandelar. */
import type { Account, World } from './types';
import { navPerUnitSEK } from './instruments/funds';

/** Schablonintäkt på fondandelar som ägs av ett aktiebolag: 0,4 % av värdet vid årets början. */
export const FUND_SCHABLON = 0.004;
export const isCorporate = (a: Account) => a.type === 'HOLDING' || a.type === 'BOLAG';

/** Lägg instrumentvinster och obligationsräntor som tillkommit mellan två lägen till bolagskontonas skatteunderlag. */
export function corpInstrumentTax(before: World, after: World): World {
  if (before.accounts === after.accounts) return after;
  const prev = new Map(before.accounts.map((a) => [a.id, a]));
  let changed = false;
  const accounts = after.accounts.map((a) => {
    const p = prev.get(a.id);
    if (!p || !isCorporate(a)) return a;
    const d = a.realizedGainsYTD - p.realizedGainsYTD + (a.dividendsYTD - p.dividendsYTD);
    if (d === 0) return a;
    changed = true;
    return { ...a, taxableYTD: a.taxableYTD + d };
  });
  return changed ? { ...after, accounts } : after;
}

/** Fondandelarnas värde i ett konto. */
export function fundValueSEK(w: World, a: Account): number {
  let v = 0;
  for (const p of a.derivs ?? []) {
    if (p.kind !== 'fund') continue;
    const f = w.funds.find((x) => x.id === p.key.slice(4));
    if (f) v += p.qty * navPerUnitSEK(w, f);
  }
  return v;
}

/** Lägg en instrumentvinst till skatteunderlaget om kontot är ett bolagskonto. */
export const taxCorpGain = (a: Account, gain: number): Account => (isCorporate(a) && gain !== 0 ? { ...a, taxableYTD: a.taxableYTD + gain } : a);
