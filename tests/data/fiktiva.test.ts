import { describe, it, expect } from 'vitest';
import { ALL_COMPANIES } from '../../src/data/companies';
import { SECTOR_BY_ID } from '../../src/data/sectors';

describe('påhittade bolag', () => {
  const fx = ALL_COMPANIES.filter((c) => c.fictional);
  it('finns exakt åtta, alla med id fx-*', () => {
    expect(fx).toHaveLength(8);
    expect(fx.every((c) => c.id.startsWith('fx-') && c.dataQuality === 'fiktiv')).toBe(true);
  });
  it('har giltiga branscher och unika tickers', () => {
    expect(fx.every((c) => c.sector in SECTOR_BY_ID)).toBe(true);
    const tickers = new Set(ALL_COMPANIES.map((c) => `${c.country}:${c.ticker}`));
    expect(tickers.size).toBe(ALL_COMPANIES.length);
  });
  it('Polstjärnan Gruv ligger på First North', () => {
    expect(fx.find((c) => c.id === 'fx-pol')?.list).toBe('FirstNorth');
  });
  it('inget riktigt bolag är märkt påhittat', () => {
    expect(ALL_COMPANIES.filter((c) => !c.id.startsWith('fx-') && c.fictional)).toHaveLength(0);
  });
});
