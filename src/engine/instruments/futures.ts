/** Terminer på index, råvaror och valutor med daglig avräkning. */
import type { World } from '../types';
import { TRADING_DAYS_PER_YEAR } from '../types';
import { gameDateObj } from '../../media/calendar';
import { thirdFriday, indexLevel } from './options';

export const FUTURE_UNDERLYINGS = [
  { id: 'IDX', namn: 'NORDENINDEX', marginal: 0.1, multiplier: 100, enhet: 'punkter' },
  { id: 'OIL', namn: 'Brentolja', marginal: 0.15, multiplier: 100, enhet: 'fat' },
  { id: 'GOLD', namn: 'Guld', marginal: 0.15, multiplier: 10, enhet: 'uns' },
  { id: 'COPPER', namn: 'Koppar', marginal: 0.15, multiplier: 1, enhet: 'ton' },
  { id: 'EL', namn: 'Nordisk el', marginal: 0.15, multiplier: 100, enhet: 'MWh' },
  { id: 'SALMON', namn: 'Lax', marginal: 0.15, multiplier: 1000, enhet: 'kg' },
  { id: 'EUR', namn: 'EUR/SEK', marginal: 0.1, multiplier: 100_000, enhet: 'EUR' },
  { id: 'NOK', namn: 'NOK/SEK', marginal: 0.1, multiplier: 100_000, enhet: 'NOK' },
  { id: 'DKK', namn: 'DKK/SEK', marginal: 0.1, multiplier: 100_000, enhet: 'DKK' },
  { id: 'USD', namn: 'USD/SEK', marginal: 0.1, multiplier: 100_000, enhet: 'USD' },
  { id: 'BTC', namn: 'Bitcoin', marginal: 0.5, multiplier: 1, enhet: 'BTC' },
  { id: 'ETH', namn: 'Ethereum', marginal: 0.5, multiplier: 10, enhet: 'ETH' },
] as const;
export type FutureUnderlying = (typeof FUTURE_UNDERLYINGS)[number]['id'];
export const underlyingInfo = (id: string) => FUTURE_UNDERLYINGS.find((u) => u.id === id);

/** Två närmaste kvartalsförfall (tredje fredagen i mars, juni, september, december) efter idag. */
export function futureExpiries(day: number): number[] {
  const d = gameDateObj(day);
  const out: number[] = [];
  for (let k = 0; out.length < 2 && k < 12; k++) {
    const m = d.getUTCMonth() + k;
    if (m % 12 % 3 !== 2) continue;
    const e = thirdFriday(d.getUTCFullYear() + Math.floor(m / 12), m % 12);
    if (e > day) out.push(e);
  }
  return out;
}

export const futureKey = (underlying: string, expiryDay: number) => `FUT:${underlying}:${expiryDay}`;
export function parseFutureKey(key: string): { underlying: string; expiryDay: number } | null {
  const p = key.split(':');
  if (p.length !== 3 || p[0] !== 'FUT' || !underlyingInfo(p[1]) || !Number.isInteger(Number(p[2]))) return null;
  return { underlying: p[1], expiryDay: Number(p[2]) };
}

/** Spotpris i SEK per enhet. */
export function spotSEK(w: World, u: string): number {
  const m = w.macro, usd = m.usdSEK ?? 10.5;
  switch (u) {
    case 'IDX': return indexLevel(w);
    case 'OIL': return m.commodities.oil * usd;
    case 'GOLD': return m.commodities.gold * usd;
    case 'COPPER': return m.commodities.copper * usd;
    case 'EL': return m.commodities.electricity * 1000;
    case 'SALMON': return (m.commodities.salmon ?? 85) * m.fx.NOK;
    case 'EUR': return m.fx.EUR;
    case 'NOK': return m.fx.NOK;
    case 'DKK': return m.fx.DKK;
    case 'USD': return usd;
    case 'BTC': return (m.crypto?.btc ?? 95_000) * usd;
    case 'ETH': return (m.crypto?.eth ?? 3_500) * usd;
    default: return 0;
  }
}
function carryYield(w: World, u: string): number {
  const p = w.macro.perCountry;
  return u === 'IDX' ? 0.03 : u === 'EUR' ? p.FI.policyRate : u === 'NOK' ? p.NO.policyRate : u === 'DKK' ? p.DK.policyRate : u === 'USD' ? 0.04 : 0;
}
/** Terminspris i SEK per enhet: spot · e^((r − y)·t). */
export function futurePriceSEK(w: World, key: string): number {
  const f = parseFutureKey(key);
  if (!f) return 0;
  const t = Math.max(0, (f.expiryDay - w.day) / TRADING_DAYS_PER_YEAR);
  return spotSEK(w, f.underlying) * Math.exp((w.macro.perCountry.SE.policyRate - carryYield(w, f.underlying)) * t);
}

/**
 * Daglig avräkning: vinst eller förlust sedan föregående avräkning bokas mot kontot och avgCost
 * sätts till dagens pris (per kontrakt). Förfallna terminer avräknas mot spot och tas bort.
 */
export function markToMarket(w: World): World {
  if (!w.accounts.some((a) => a.derivs?.some((p) => p.kind === 'future'))) return w;
  return {
    ...w,
    accounts: w.accounts.map((acc) => {
      if (!acc.derivs?.some((p) => p.kind === 'future')) return acc;
      let cash = acc.cashSEK, realized = acc.realizedGainsYTD;
      const derivs = [];
      for (const p of acc.derivs) {
        const f = p.kind === 'future' ? parseFutureKey(p.key) : null;
        if (!f) { derivs.push(p); continue; }
        const mult = underlyingInfo(f.underlying)!.multiplier;
        const expired = w.day >= f.expiryDay;
        const px = (expired ? spotSEK(w, f.underlying) : futurePriceSEK(w, p.key)) * mult;
        const pnl = p.qty * (px - p.avgCost);
        cash += pnl; realized += pnl;
        if (!expired) derivs.push({ ...p, avgCost: px });
      }
      return { ...acc, cashSEK: cash, realizedGainsYTD: realized, derivs };
    }),
  };
}
