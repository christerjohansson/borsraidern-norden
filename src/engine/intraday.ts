/**
 * Intradag: börsdagen räknas fram när den öppnar (nyheter, AI, stängningskurs) och kurserna
 * rör sig sedan längs en deterministisk brygga från gårdagens stängning till dagens stängning.
 */
import type { World } from './types';
import { stepDay } from './world';

/** Börsen är öppen 09:00–17:30. */
export const OPEN_MINUTES = 510;
export interface IntradayState { from: Record<string, number>; to: Record<string, number>; vol: Record<string, number>; f: number }

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}
/** Daglig volatilitet från de senaste 21 dagarna (golv 0,5 %, tak 8 %). */
function dailyVol(history: number[]): number {
  const s = history.slice(-22);
  if (s.length < 3) return 0.015;
  let sum = 0, n = 0;
  for (let i = 1; i < s.length; i++) if (s[i] > 0 && s[i - 1] > 0) { const r = Math.log(s[i] / s[i - 1]); sum += r * r; n++; }
  return Math.min(0.08, Math.max(0.005, Math.sqrt(sum / Math.max(1, n))));
}

function bridge(id: string, day: number, from: number, to: number, vol: number, f: number): number {
  if (f >= 1 || !(from > 0)) return to;
  if (f <= 0) return from;
  const base = from * (to / from) ** f;
  // Tre sinusvågor med slumpad fas: mjuk rörelse som är noll vid öppning och stängning.
  let wave = 0;
  for (let i = 0; i < 3; i++) wave += Math.sin(2 * Math.PI * (i + 1) * 1.7 * f + 2 * Math.PI * hash(`${id}:${day}:${i}`)) / (i + 1);
  return Math.max(0.01, base * Math.exp(0.5 * vol * Math.sqrt(f * (1 - f)) * wave));
}

/** Öppna en ny börsdag: räkna fram dagen och sätt kurserna till gårdagens stängning. */
export function startDay(w0: World): World {
  const w = w0.intraday ? finishDay(w0) : w0;
  const next = stepDay(w);
  if (next === w || next.day === w.day) return next;
  const from: Record<string, number> = {}, to: Record<string, number> = {}, vol: Record<string, number> = {};
  const gaps = new Map((next.reportsToday ?? []).map((r) => [r.companyId, r.gap]));
  for (const c of next.companies) {
    to[c.id] = c.price; vol[c.id] = dailyVol(c.history);
    // Öppning = gårdagens stängning justerad för händelser vid öppningen (utdelning, emission).
    const h = c.history;
    from[c.id] = h.length >= 2 && h[h.length - 1] > 0 ? h[h.length - 2] * (c.price / h[h.length - 1]) : c.price;
    // Rapport före öppning: aktien öppnar med ett kursgap.
    const gap = gaps.get(c.id);
    if (gap !== undefined) from[c.id] *= 1 + gap;
  }
  return {
    ...next,
    companies: next.companies.map((c) => (c.status === 'listed' && from[c.id] !== undefined ? { ...c, price: from[c.id] } : c)),
    intraday: { from, to, vol, f: 0 },
  };
}

/** Flytta klockan df (andel av dagen) framåt. Vid dagens slut gäller stängningskursen exakt. */
export function advanceIntraday(w: World, df: number): World {
  const it = w.intraday;
  if (!it) return w;
  const f = Math.min(1, it.f + Math.max(0, df));
  return {
    ...w,
    companies: w.companies.map((c) => {
      if (c.status !== 'listed' || it.to[c.id] === undefined || it.from[c.id] === undefined) return c;
      return { ...c, price: bridge(c.id, w.day, it.from[c.id], it.to[c.id], it.vol[c.id] ?? 0.015, f) };
    }),
    intraday: { ...it, f },
  };
}

/** Flytta klockan till exakt klockslag f (används vid omspelning). */
export function seekIntraday(w: World, f: number): World {
  const it = w.intraday;
  if (!it) return w;
  const g = Math.min(1, Math.max(it.f, f));
  return {
    ...w,
    companies: w.companies.map((c) => (c.status !== 'listed' || it.to[c.id] === undefined || it.from[c.id] === undefined ? c : { ...c, price: bridge(c.id, w.day, it.from[c.id], it.to[c.id], it.vol[c.id] ?? 0.015, g) })),
    intraday: { ...it, f: g },
  };
}

/** Avsluta dagen: stängningskurser och ingen pågående dag. */
export function finishDay(w: World): World {
  const it = w.intraday;
  if (!it) return w;
  const { intraday: _drop, ...rest } = w;
  return { ...rest, companies: w.companies.map((c) => (it.to[c.id] !== undefined && c.status === 'listed' ? { ...c, price: it.to[c.id] } : c)) };
}

/** Klockslag för en andel av börsdagen. */
export function clockLabel(f: number): string {
  const m = 9 * 60 + Math.round(Math.min(1, Math.max(0, f)) * OPEN_MINUTES);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
