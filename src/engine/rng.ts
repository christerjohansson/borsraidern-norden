/** Seedad, deterministisk slumpgenerator (mulberry32) med normalfördelning (Box–Muller). */
export interface Rng {
  /** Likformigt tal i [0, 1). */
  next(): number;
  /** Standardnormalfördelat tal N(0, 1). */
  normal(): number;
  /** Heltal i [min, max] inklusive. */
  int(min: number, max: number): number;
  /** Internt tillstånd som kan sparas och återställas. */
  state(): number;
}

export function restoreRng(state: number): Rng {
  let s = state >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    normal() {
      let u = 0;
      while (u === 0) u = next();
      const v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    state: () => s,
  };
}

export function createRng(seed: number): Rng {
  return restoreRng((seed ^ 0x9e3779b9) >>> 0);
}

/** Stabil hash av en sträng (FNV-1a) för egna slumpströmmar per bolag eller ärende. */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
