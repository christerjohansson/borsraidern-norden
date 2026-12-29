const nf0 = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const kr = (v: number) => `${nf0.format(Math.round(v))} kr`;
export const num = (v: number) => nf0.format(Math.round(v));
export const price = (v: number) => (v >= 1000 ? nf0.format(v) : nf2.format(v));
export const pct = (v: number, digits = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(digits).replace('.', ',')} %`;
export const share = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace('.', ',')} %`;
export function big(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e12) return `${nf0.format(Math.round(v / 1e9))} mdr`;
  if (a >= 1e9) return `${(v / 1e9).toFixed(1).replace('.', ',')} mdr`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',')} mn`;
  return nf0.format(Math.round(v));
}
export const COUNTRY_NAMES = { SE: 'Sverige', FI: 'Finland', DK: 'Danmark', NO: 'Norge', IS: 'Island' } as const;
export const LIST_NAMES = { Large: 'Large Cap', Mid: 'Mid Cap', Small: 'Small Cap', FirstNorth: 'First North', Growth: 'Euronext Growth' } as const;
export const LIST_SHORT = { Large: 'Large', Mid: 'Mid', Small: 'Small', FirstNorth: 'First North', Growth: 'Growth' } as const;
export const trend = (v: number) => (v > 0 ? 'upp' : v < 0 ? 'ned' : '');
/** Andel med anpassad precision (små andelar visas med fler decimaler). */
export const smallShare = (v: number) => (v === 0 ? '0 %' : v < 0.0001 ? '< 0,01 %' : v < 0.01 ? `${(v * 100).toFixed(2).replace('.', ',')} %` : `${(v * 100).toFixed(1).replace('.', ',')} %`);

/** Spelaren som vyn är byggd för ('p' i enspelarläget). */
export const meOf = (v: { me?: string }): string => v.me ?? 'p';
