import { pickPersonas } from '../data/personas';
/** Startkoder för klassrumsspel: alla inställningar som avgör marknaden i tolv tecken med kontrollsiffra. */
import type { GameConfig } from '../engine/types';

const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CAPITALS = [1e7, 1e8, 1e9] as const;
const DIFF = ['lätt', 'normal', 'svår'] as const;
const EVENTS = [0.5, 1, 2] as const;
const VERSION = 1;

export interface CodeParams {
  seed: number;
  capital: (typeof CAPITALS)[number];
  ai: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  aiDifficulty: (typeof DIFF)[number];
  playerDifficulty: (typeof DIFF)[number];
  years: number;
  events: (typeof EVENTS)[number];
  /** De tre första tecknen i moddens kontrollsumma (eller hela summan vid kodning). */
  modHash?: string;
  modOnly?: boolean;
}
export const MAX_SEED = 2 ** 19 - 1;

// Fält och bitbredd i ordning (53 bitar data + 2 utfyllnad = 11 tecken, plus en kontrollsiffra).
const FIELDS: [keyof Packed, number][] = [['version', 2], ['seed', 19], ['capital', 2], ['ai', 3], ['aiDiff', 2], ['playerDiff', 2], ['years', 4], ['events', 2], ['hasMod', 1], ['modOnly', 1], ['mod', 15], ['pad', 2]];
interface Packed { version: number; seed: number; capital: number; ai: number; aiDiff: number; playerDiff: number; years: number; events: number; hasMod: number; modOnly: number; mod: number; pad: number }

/** Viktad kontrollsumma modulo 31 (primtal): alla enkla felskrivningar upptäcks utom 0↔Z. */
const check = (chars: number[]) => chars.reduce((s, v, i) => s + v * (i + 1), 0) % 31;

export function encodeCode(p: CodeParams): string {
  if (!Number.isInteger(p.seed) || p.seed < 0 || p.seed > MAX_SEED) throw new Error(`Startfröet måste vara ett heltal mellan 0 och ${MAX_SEED}.`);
  if (!Number.isInteger(p.years) || p.years < 1 || p.years > 10) throw new Error('Längden måste vara 1–10 år.');
  const modChars = p.modHash ? p.modHash.slice(0, 3).toUpperCase() : '';
  const mod = modChars ? [...modChars].reduce((v, ch) => v * 32 + B32.indexOf(ch), 0) : 0;
  const packed: Packed = {
    version: VERSION, seed: p.seed, capital: CAPITALS.indexOf(p.capital), ai: p.ai, aiDiff: DIFF.indexOf(p.aiDifficulty), playerDiff: DIFF.indexOf(p.playerDifficulty),
    years: p.years, events: EVENTS.indexOf(p.events), hasMod: modChars ? 1 : 0, modOnly: modChars && p.modOnly ? 1 : 0, mod, pad: 0,
  };
  if (packed.capital < 0 || packed.aiDiff < 0 || packed.playerDiff < 0 || packed.events < 0 || packed.ai < 0 || packed.ai > 6) throw new Error('Ogiltiga inställningar för startkoden.');
  let v = 0n;
  for (const [k, bits] of FIELDS) v = (v << BigInt(bits)) | BigInt(packed[k]);
  const chars: number[] = [];
  for (let i = 0; i < 11; i++) { chars.unshift(Number(v & 31n)); v >>= 5n; }
  const all = [...chars, check(chars)].map((c) => B32[c]).join('');
  return `MS1-${all.slice(0, 4)}-${all.slice(4, 8)}-${all.slice(8, 12)}`;
}

/** Tar bort mellanslag och bindestreck, gör versaler och rättar förväxlingsbara tecken. */
export function normalizeCode(s: string): string {
  let c = s.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  if (c.startsWith('MS1')) c = c.slice(3);
  return c.length === 12 ? `MS1-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}` : c;
}

export function decodeCode(s: string): CodeParams | { error: string } {
  const n = normalizeCode(s);
  const raw = n.startsWith('MS1-') ? n.slice(4).replace(/-/g, '') : n;
  if (raw.length !== 12 || [...raw].some((ch) => !B32.includes(ch))) return { error: 'Startkoden ska se ut som MS1-XXXX-XXXX-XXXX.' };
  const chars = [...raw].map((ch) => B32.indexOf(ch));
  if (check(chars.slice(0, 11)) !== chars[11]) return { error: 'Startkoden stämmer inte (fel kontrollsiffra). Kontrollera att den är rätt avskriven.' };
  let v = 0n;
  for (const c of chars.slice(0, 11)) v = (v << 5n) | BigInt(c);
  const p = {} as Packed;
  for (const [k, bits] of [...FIELDS].reverse()) { p[k] = Number(v & ((1n << BigInt(bits)) - 1n)); v >>= BigInt(bits); }
  if (p.version !== VERSION) return { error: 'Startkoden är gjord för en annan version av spelet.' };
  if (p.capital > 2 || p.aiDiff > 2 || p.playerDiff > 2 || p.events > 2 || p.ai > 6 || p.years < 1 || p.years > 10) return { error: 'Startkoden innehåller ogiltiga värden.' };
  let modHash: string | undefined;
  if (p.hasMod) { let m = p.mod; modHash = ''; for (let i = 0; i < 3; i++) { modHash = B32[m & 31] + modHash; m >>= 5; } }
  return {
    seed: p.seed, capital: CAPITALS[p.capital], ai: p.ai as CodeParams['ai'], aiDifficulty: DIFF[p.aiDiff], playerDifficulty: DIFF[p.playerDiff],
    years: p.years, events: EVENTS[p.events], modHash, modOnly: !!p.modOnly,
  };
}

/** Inställningarna för ett klassrumsspel med koden. Klassrumsspel körs som sandlåda och slutar efter `years` år. */
export function codeToConfig(p: CodeParams, code: string, playerName: string): GameConfig {
  return {
    mode: 'sandlåda', seed: p.seed, startCapitalSEK: p.capital, aiCount: p.ai, personas: pickPersonas(p.seed, p.ai), aiDifficulty: p.aiDifficulty, eventFrequency: p.events,
    antitrust: true, playerName: playerName.trim() || 'Elev', playerDifficulty: p.playerDifficulty, classroom: { code: normalizeCode(code), years: p.years },
    ...(p.modHash ? { mod: { name: '', hash: '', only: !!p.modOnly } } : {}),
  };
}
