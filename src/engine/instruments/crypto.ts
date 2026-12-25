/** Krypto (spot) och fysiska råvarulager. */
import type { MacroState } from '../types';
import { createRng } from '../rng';

/** Ett kontrakt = 0,01 bitcoin eller 0,1 ether. */
export const CRYPTO = { BTC: { namn: 'Bitcoin', unit: 0.01 }, ETH: { namn: 'Ethereum', unit: 0.1 } } as const;
/** Fysiska råvaror: enhet per kontrakt och lagringskostnad per år. */
export const PHYSICAL = {
  OIL: { namn: 'Olja', enhet: '100 fat', mult: 100, storage: 0.06 },
  GOLD: { namn: 'Guld', enhet: '10 uns', mult: 10, storage: 0.005 },
  COPPER: { namn: 'Koppar', enhet: '1 ton', mult: 1, storage: 0.03 },
} as const;
export type CryptoId = keyof typeof CRYPTO;
export type PhysicalId = keyof typeof PHYSICAL;

/** Kryptopris i SEK per kontrakt. */
export function cryptoSEK(m: MacroState, id: string): number {
  const c = CRYPTO[id as CryptoId];
  if (!c) return 0;
  return (id === 'BTC' ? m.crypto.btc : m.crypto.eth) * (m.usdSEK ?? 10.5) * c.unit;
}
/** Spotvärde i SEK per kontrakt fysisk råvara. */
export function physicalSEK(m: MacroState, id: string): number {
  const p = PHYSICAL[id as PhysicalId];
  if (!p) return 0;
  const usd = m.usdSEK ?? 10.5;
  const spot = id === 'OIL' ? m.commodities.oil : id === 'GOLD' ? m.commodities.gold : m.commodities.copper;
  return spot * usd * p.mult;
}

/** Ett dygn för kryptomarknaden: hög volatilitet och sällsynta krascher (egen slumpström). */
export function stepCrypto(m: MacroState): MacroState['crypto'] {
  const cur = m.crypto ?? { btc: 95_000, eth: 3_500 };
  const rng = createRng(((m.day + 1) * 2246822519 + Math.round(cur.btc)) >>> 0);
  const z = rng.normal(), e = 0.8 * z + 0.6 * rng.normal();
  const crash = rng.next() < 1 / 400 ? 1 - (0.3 + 0.3 * rng.next()) : 1;
  return {
    btc: Math.max(100, cur.btc * Math.exp(0.0004 + 0.044 * z) * crash),
    eth: Math.max(5, cur.eth * Math.exp(0.0003 + 0.055 * e) * crash),
  };
}
