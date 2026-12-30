// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { NordicMap, nordicMarkets, EXCHANGES } from '../../src/ui/NordicMap';
import { Market } from '../../src/ui/Market';
import type { CompanyRow } from '../../src/worker/protocol';

afterEach(cleanup);

const row = (over: Partial<CompanyRow> = {}): CompanyRow => ({
  id: 'se-a', name: 'Alfa AB', ticker: 'ALFA', country: 'SE', list: 'Large', sector: 'verkstad', currency: 'SEK', price: 100, change1d: 0.01, change1y: 0.1,
  marketCapSEK: 1e10, pe: 15, evEbit: 12, yieldPct: 3, dataQuality: 'uppskattad', status: 'listed', controllerId: null,
  listedClasses: [{ cls: 'B', votes: 1 }], myQty: 0, myVotes: 0, upside: 0.1, fxToSEK: 1, fictional: false, watched: false, leverage: 1, ...over,
} as CompanyRow);

const companies = [
  row({ id: 'se-a', marketCapSEK: 3e11, change1d: 0.02 }),
  row({ id: 'se-b', marketCapSEK: 1e11, change1d: -0.02 }),
  row({ id: 'se-c', marketCapSEK: 5e11, change1d: 0.5, status: 'delisted' }),
  row({ id: 'no-a', country: 'NO', marketCapSEK: 2e11, change1d: -0.01 }),
  row({ id: 'fi-a', country: 'FI', marketCapSEK: 1e11, change1d: 0 }),
  row({ id: 'dk-a', country: 'DK', marketCapSEK: 4e11, change1d: 0.005 }),
  row({ id: 'is-a', country: 'IS', marketCapSEK: 1e10, change1d: 0.03 }),
];

describe('nordicMarkets', () => {
  it('räknar noterade bolag, börsvärde och börsvärdesviktad rörelse per land', () => {
    const m = nordicMarkets(companies);
    expect(m.SE.count).toBe(2);
    expect(m.SE.capSEK).toBe(4e11);
    expect(m.SE.change1d).toBeCloseTo((3e11 * 0.02 + 1e11 * -0.02) / 4e11, 10);
    expect(m.NO).toEqual({ count: 1, capSEK: 2e11, change1d: -0.01 });
  });
  it('ger noll för ett land utan bolag', () => {
    expect(nordicMarkets([row()]).IS).toEqual({ count: 0, capSEK: 0, change1d: 0 });
  });
});

describe('NordicMap', () => {
  it('visar de fem huvudstäderna med börsnamn och källhänvisning', () => {
    render(<NordicMap companies={companies} onOpenCountry={() => {}} />);
    for (const name of ['Stockholm', 'Oslo', 'Köpenhamn', 'Helsingfors', 'Reykjavik']) expect(screen.getByText(name)).toBeTruthy();
    expect(EXCHANGES.NO.exchange).toBe('Oslo Børs');
    expect(screen.getByText(/Kartdata: Natural Earth/)).toBeTruthy();
    expect(screen.getByRole('img', { name: /Karta över Norden/ })).toBeTruthy();
  });
  it('visar antal bolag och dagens rörelse i etiketten', () => {
    render(<NordicMap companies={companies} onOpenCountry={() => {}} />);
    const sthlm = screen.getByRole('button', { name: /Nasdaq Stockholm/ });
    expect(sthlm.textContent).toMatch(/2 noterade/);
    expect(sthlm.textContent).toMatch(/\+1,0 %/);
  });
  it('klick på Stockholm öppnar den svenska börsen', () => {
    const onOpen = vi.fn();
    render(<NordicMap companies={companies} onOpenCountry={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: /^Öppna Nasdaq Stockholm, Stockholm/ }));
    expect(onOpen).toHaveBeenCalledWith('SE');
    fireEvent.click(screen.getByRole('button', { name: /^Öppna Nasdaq Iceland, Reykjavik/ }));
    expect(onOpen).toHaveBeenLastCalledWith('IS');
  });
});

describe('Marknad öppnad från kartan', () => {
  it('visar bara det valda landets bolag och landet kan bytas efteråt', () => {
    render(<Market companies={companies} onSelect={() => {}} initialCountry="NO" />);
    const land = screen.getByLabelText('Land') as HTMLSelectElement;
    expect(land.value).toBe('NO');
    expect(screen.queryAllByText('Alfa AB')).toHaveLength(1);
    fireEvent.change(land, { target: { value: 'alla' } });
    expect(screen.queryAllByText('Alfa AB').length).toBeGreaterThan(1);
  });
});

import { marketAfter } from '../../src/ui/NordicMap';
describe('landsfiltret i Marknad', () => {
  it('sätts av kartan och återställs när Marknad öppnas på vanligt sätt', () => {
    const fromMap = marketAfter({ country: 'alla', n: 0 }, 'SE');
    expect(fromMap).toEqual({ country: 'SE', n: 1 });
    expect(marketAfter(fromMap)).toEqual({ country: 'alla', n: 2 });
    const plain = { country: 'alla', n: 5 };
    expect(marketAfter(plain)).toBe(plain);
  });
});
