import type { Currency, MacroState } from './types';

export function toSEK(amount: number, cur: Currency, m: MacroState): number {
  return cur === 'SEK' ? amount : amount * m.fx[cur];
}
export function fromSEK(amountSEK: number, cur: Currency, m: MacroState): number {
  return cur === 'SEK' ? amountSEK : amountSEK / m.fx[cur];
}
