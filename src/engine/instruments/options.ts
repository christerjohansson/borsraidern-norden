/** Standardiserade optioner: Black–Scholes, förfallodagar, lösenpriser och värdering. */
import type { CompanyState, World } from '../types';
import { TRADING_DAYS_PER_YEAR } from '../types';
import { gameDateObj } from '../../media/calendar';
import { toSEK } from '../money';
import { marketCapLocal } from '../company';

/** Normalfördelningens fördelningsfunktion (Abramowitz–Stegun 7.1.26). */
export function normCdf(x: number): number {
  const s = x < 0 ? -1 : 1, z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + s * y);
}
const pdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

export interface BsInput { S: number; K: number; t: number; r: number; q: number; sigma: number; call: boolean }
export interface BsOutput { price: number; delta: number; gamma: number; theta: number; vega: number }

/** Europeisk option med kontinuerlig utdelningsavkastning q. theta per börsdag, vega per procentenhet. */
export function blackScholes({ S, K, t, r, q, sigma, call }: BsInput): BsOutput {
  if (t <= 0 || sigma <= 0 || S <= 0 || K <= 0) {
    const dK = K * Math.exp(-r * Math.max(0, t)), dS = S * Math.exp(-q * Math.max(0, t));
    const price = Math.max(0, call ? dS - dK : dK - dS);
    const itm = call ? S > K : S < K;
    return { price, delta: itm ? (call ? 1 : -1) : 0, gamma: 0, theta: 0, vega: 0 };
  }
  const sq = sigma * Math.sqrt(t);
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * t) / sq, d2 = d1 - sq;
  const eq = Math.exp(-q * t), er = Math.exp(-r * t);
  const price = call ? S * eq * normCdf(d1) - K * er * normCdf(d2) : K * er * normCdf(-d2) - S * eq * normCdf(-d1);
  const delta = call ? eq * normCdf(d1) : eq * (normCdf(d1) - 1);
  const gamma = (eq * pdf(d1)) / (S * sq);
  const thetaYear = -(S * eq * pdf(d1) * sigma) / (2 * Math.sqrt(t)) + (call ? q * S * eq * normCdf(d1) - r * K * er * normCdf(d2) : -q * S * eq * normCdf(-d1) + r * K * er * normCdf(-d2));
  return { price: Math.max(0, price), delta, gamma, theta: thetaYear / TRADING_DAYS_PER_YEAR, vega: (S * eq * pdf(d1) * Math.sqrt(t)) / 100 };
}

const START = Date.UTC(2027, 0, 4);
/** Börsdagsindex för ett datum (inversen av gameDateObj; helger avrundas till fredagen före). */
export function dayOfDate(d: Date): number {
  const days = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - START) / 86400000);
  const weeks = Math.floor(days / 7), rest = Math.min(4, days - weeks * 7);
  return weeks * 5 + rest;
}
/** Tredje fredagen i en månad som börsdag. */
export function thirdFriday(year: number, month: number): number {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (5 - first.getUTCDay() + 7) % 7;
  return dayOfDate(new Date(Date.UTC(year, month, 1 + offset + 14)));
}
/** Förfallodagar 1, 3, 6 och 12 månader fram (tredje fredagen). */
export function expiries(day: number): number[] {
  const d = gameDateObj(day);
  return [1, 3, 6, 12].map((k) => {
    const m = d.getUTCMonth() + k;
    return thirdFriday(d.getUTCFullYear() + Math.floor(m / 12), m % 12);
  });
}

function niceStep(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x)), f = x / p;
  return (f < 1.5 ? 1 : f < 2.25 ? 2 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10) * p;
}
/** Nio lösenpriser i jämna steg runt kursen (ungefär ±30 %). */
export function strikes(spot: number): number[] {
  if (!(spot > 0)) return [];
  const step = niceStep(spot * 0.075);
  const mid = Math.round(spot / step) * step;
  return Array.from({ length: 9 }, (_, i) => +(mid + (i - 4) * step).toFixed(6)).filter((k) => k > 0);
}

export interface OptionSpec { underlying: string; call: boolean; strike: number; expiryDay: number }
export const optionKey = (underlying: string, call: boolean, strike: number, expiryDay: number) => `OPT:${underlying}:${call ? 'C' : 'P'}:${strike}:${expiryDay}`;
export function parseOptionKey(key: string): OptionSpec | null {
  const p = key.split(':');
  if (p.length !== 5 || p[0] !== 'OPT' || (p[2] !== 'C' && p[2] !== 'P')) return null;
  const strike = Number(p[3]), expiryDay = Number(p[4]);
  if (!(strike > 0) || !Number.isInteger(expiryDay)) return null;
  return { underlying: p[1], call: p[2] === 'C', strike, expiryDay };
}

/** Optionsbara underliggande: Large Cap, de 30 största i Mid Cap och NORDENINDEX. */
export function optionUnderlyings(w: World): string[] {
  const listed = w.companies.filter((c) => c.status === 'listed');
  const capSEK = (c: CompanyState) => toSEK(marketCapLocal(c), c.currency, w.macro);
  const mid = listed.filter((c) => c.list === 'Mid').sort((a, b) => capSEK(b) - capSEK(a)).slice(0, 30);
  return [...listed.filter((c) => c.list === 'Large').map((c) => c.id), ...mid.map((c) => c.id), 'IDX'];
}

function volOf(series: number[]): number {
  const s = series.slice(-64);
  if (s.length < 10) return 0.3;
  const r: number[] = [];
  for (let i = 1; i < s.length; i++) if (s[i] > 0 && s[i - 1] > 0) r.push(Math.log(s[i] / s[i - 1]));
  const mean = r.reduce((a, b) => a + b, 0) / (r.length || 1);
  const v = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, r.length - 1)) * Math.sqrt(TRADING_DAYS_PER_YEAR);
  return Math.min(1.2, Math.max(0.15, v || 0.3));
}
/** Historisk årsvolatilitet (golv 15 %, tak 120 %). */
export const historicalVol = (c: CompanyState) => volOf(c.history);

/** NORDENINDEX-nivå (bas 1000 vid start). */
export const indexBase = (w: World) => w.indexBase ?? (w.indexHistory[0] || 1);
export const indexLevel = (w: World) => ((w.indexHistory[w.indexHistory.length - 1] ?? 1) / indexBase(w)) * 1000;

/** Underliggande data i lokal valuta: kurs, volatilitet, utdelningsavkastning, ränta och valutakurs. */
export function underlyingData(w: World, underlying: string): { S: number; sigma: number; q: number; r: number; fx: number } | null {
  if (underlying === 'IDX') {
    const b = indexBase(w), levels = w.indexHistory.slice(-64).map((v) => (v / b) * 1000);
    return { S: indexLevel(w), sigma: volOf(levels), q: 0.03, r: w.macro.perCountry.SE.policyRate, fx: 1 };
  }
  const c = w.companies.find((x) => x.id === underlying);
  if (!c) return null;
  const S = c.status === 'bankrupt' ? 0 : c.price;
  const event = 1 + Math.min(0.5, Math.abs(c.newsDrift) * 5);
  return { S, sigma: historicalVol(c) * event, q: S > 0 ? c.dividendPerShare / S : 0, r: w.macro.perCountry[c.country].policyRate, fx: toSEK(1, c.currency, w.macro) };
}

/** Optionens teoretiska värde per aktie (indexpunkt) i SEK; 0 efter förfall. */
export function optionQuote(w: World, key: string): (BsOutput & { spotSEK: number }) | null {
  const o = parseOptionKey(key);
  if (!o || w.day > o.expiryDay) return null;
  const u = underlyingData(w, o.underlying);
  if (!u) return null;
  const bs = blackScholes({ S: u.S, K: o.strike, t: (o.expiryDay - w.day) / TRADING_DAYS_PER_YEAR, r: u.r, q: u.q, sigma: u.sigma, call: o.call });
  return { ...bs, price: bs.price * u.fx, spotSEK: u.S * u.fx };
}
export const optionValueSEK = (w: World, key: string) => optionQuote(w, key)?.price ?? 0;
