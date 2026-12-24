import { describe, it, expect } from 'vitest';
import { loadCompanies } from '../../src/data/loadCompanies';

const ok = {
  id: 'se-volvo', name: 'AB Volvo', ticker: 'VOLV B', country: 'SE', list: 'Large', sector: 'fordon', currency: 'SEK',
  shareClasses: [{ cls: 'A', shares: 100, votesPerShare: 10, listed: true }, { cls: 'B', shares: 900, votesPerShare: 1, listed: true }],
  marketCap: 500e9, revenue: 500e9, ebit: 60e9, netDebt: 10e9, dividendPerShare: 7, dataQuality: 'känd',
};

describe('loadCompanies', () => {
  it('laddar ett giltigt bolag', () => {
    expect(loadCompanies([ok])).toHaveLength(1);
  });
  it('kräver ticker', () => {
    const { ticker, ...rest } = ok;
    expect(() => loadCompanies([rest])).toThrow(/ticker/);
  });
  it('avvisar okänd bransch', () => {
    expect(() => loadCompanies([{ ...ok, sector: 'flygande-bilar' }])).toThrow(/sector/);
  });
  it('avvisar okänd datakvalitet', () => {
    expect(() => loadCompanies([{ ...ok, dataQuality: 'gissad' }])).toThrow(/dataQuality/);
  });
  it('avvisar dubblett-id', () => {
    expect(() => loadCompanies([ok, { ...ok, ticker: 'X' }])).toThrow(/dubblett/i);
  });
  it('kräver aktieslag', () => {
    expect(() => loadCompanies([{ ...ok, shareClasses: [] }])).toThrow(/shareClasses/);
  });
  it('avvisar negativt börsvärde', () => {
    expect(() => loadCompanies([{ ...ok, marketCap: -1 }])).toThrow(/marketCap/);
  });
  it('felmeddelandet namnger bolaget', () => {
    expect(() => loadCompanies([{ ...ok, marketCap: -1 }])).toThrow(/AB Volvo/);
  });
});
