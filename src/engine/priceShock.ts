/** Kursändring som också gäller resten av en pågående börsdag (intradagsbryggan skalas med samma faktor). */
import type { World } from './types';

export function shiftPrice(w: World, companyId: string, newPrice: number): World {
  const c = w.companies.find((x) => x.id === companyId);
  if (!c || !(c.price > 0) || !(newPrice > 0)) return w;
  const k = newPrice / c.price;
  const it = w.intraday;
  return {
    ...w,
    companies: w.companies.map((x) => (x.id === companyId ? { ...x, price: newPrice } : x)),
    intraday: it && it.to[companyId] !== undefined ? { ...it, from: { ...it.from, [companyId]: (it.from[companyId] ?? newPrice) * k }, to: { ...it.to, [companyId]: it.to[companyId] * k } } : it,
  };
}
