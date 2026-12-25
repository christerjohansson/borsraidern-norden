// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { NewGame, DISCLAIMER } from '../../src/ui/NewGame';
import { OrderForm } from '../../src/ui/OrderForm';
import { Market } from '../../src/ui/Market';
import { GLOSSARY } from '../../src/data/glossary';
import type { CompanyRow } from '../../src/worker/protocol';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);

const row = (over: Partial<CompanyRow> = {}): CompanyRow => ({
  id: 'se-a', name: 'Alfa AB', ticker: 'ALFA', country: 'SE', list: 'Large', sector: 'verkstad', currency: 'SEK', price: 100, change1d: 0.01, change1y: 0.1,
  marketCapSEK: 1e10, pe: 15, evEbit: 12, yieldPct: 3, dataQuality: 'uppskattad', status: 'listed', controllerId: null,
  listedClasses: [{ cls: 'A', votes: 10 }, { cls: 'B', votes: 1 }], myQty: 0, myVotes: 0, upside: 0.1, fxToSEK: 1, fictional: false, watched: false, leverage: 1, ...over,
});
const acc = (id: string, type: 'ISK' | 'AF') => ({ id, label: type === 'ISK' ? 'ISK' : 'AF-konto', ownerId: 'p', type, cashSEK: 1e6, loanSEK: 0, positions: [], derivs: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0, valueSEK: 1e6, ltv: 0, maxLtv: 0, marginCall: false, borrowRoom: 0 });

describe('Nytt spel', () => {
  it('visar simuleringstexten och skickar vald konfiguration', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
    const capital = screen.getByLabelText('Startkapital') as HTMLSelectElement;
    expect(Array.from(capital.options).map((o) => Number(o.value))).toEqual([10_000_000, 100_000_000, 1_000_000_000]);
    fireEvent.change(capital, { target: { value: '1000000000' } });
    fireEvent.change(screen.getByLabelText('Motspelare'), { target: { value: '4' } });
    fireEvent.click(screen.getByLabelText('Sandlåda'));
    fireEvent.click(screen.getByText('Starta spelet'));
    const cfg = onStart.mock.calls[0][0] as GameConfig;
    expect(cfg.startCapitalSEK).toBe(1_000_000_000);
    expect(cfg.aiCount).toBe(4);
    expect(cfg.mode).toBe('sandlåda');
  });
  it('spelläge har mål', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    fireEvent.click(screen.getByLabelText('Spelläge'));
    fireEvent.change(screen.getByLabelText('Mål'), { target: { value: 'kontroll50' } });
    fireEvent.click(screen.getByText('Starta spelet'));
    expect(onStart.mock.calls[0][0].goal).toBe('kontroll50');
  });
});

describe('Order', () => {
  it('visar felmeddelande och inaktiverar blankning på ISK', () => {
    render(<OrderForm company={row()} accounts={[acc('p-isk', 'ISK'), acc('p-af', 'AF')]} onOrder={() => {}} error="Otillräcklig täckning" />);
    expect(screen.getByText('Otillräcklig täckning')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Konto'), { target: { value: 'p-isk' } });
    expect((screen.getByLabelText('Blanka') as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Konto'), { target: { value: 'p-af' } });
    expect((screen.getByLabelText('Blanka') as HTMLInputElement).disabled).toBe(false);
  });
  it('skickar en köporder', () => {
    const onOrder = vi.fn();
    render(<OrderForm company={row()} accounts={[acc('p-af', 'AF')]} onOrder={onOrder} />);
    fireEvent.input(screen.getByLabelText('Antal aktier'), { target: { value: '250' } });
    fireEvent.click(screen.getByText('Köp'));
    expect(onOrder.mock.calls[0][0]).toMatchObject({ type: 'order', accountId: 'p-af', companyId: 'se-a', qty: 250 });
  });
});

describe('Marknad', () => {
  const rows = [row(), row({ id: 'no-b', name: 'Beta ASA', country: 'NO', marketCapSEK: 5e10, dataQuality: 'fiktiv' }), row({ id: 'se-c', name: 'Gamma AB', list: 'FirstNorth', marketCapSEK: 1e8 })];
  it('sorterar på börsvärde och visar datakvalitet', () => {
    render(<Market companies={rows} onSelect={() => {}} />);
    const names = screen.getAllByTestId('bolagsnamn').map((e) => e.textContent);
    expect(names[0]).toBe('Beta ASA');
    expect(screen.getAllByText('fiktiv').length).toBeGreaterThan(0);
  });
  it('filtrerar på land och lista', () => {
    render(<Market companies={rows} onSelect={() => {}} />);
    fireEvent.change(screen.getByLabelText('Land'), { target: { value: 'SE' } });
    expect(screen.getAllByTestId('bolagsnamn').map((e) => e.textContent)).toEqual(['Alfa AB', 'Gamma AB']);
    fireEvent.change(screen.getByLabelText('Lista'), { target: { value: 'FirstNorth' } });
    expect(screen.getAllByTestId('bolagsnamn').map((e) => e.textContent)).toEqual(['Gamma AB']);
  });
});

describe('Ordlista', () => {
  it('har minst 60 begrepp med korta och långa förklaringar', () => {
    const e = Object.values(GLOSSARY);
    expect(e.length).toBeGreaterThanOrEqual(60);
    for (const g of e) { expect(g.kort.length).toBeGreaterThan(5); expect(g.lang.length).toBeGreaterThan(10); }
  });
});
