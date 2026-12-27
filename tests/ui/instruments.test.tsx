// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { Derivat } from '../../src/ui/Derivat';
import { legsFor, payoffAtExpiry } from '../../src/engine/instruments/strategies';
import { Rantor } from '../../src/ui/Rantor';
import { Fonder } from '../../src/ui/Fonder';
import { BankPanel } from '../../src/ui/BankPanel';
import { buildView } from '../../src/worker/protocol';
import { bankView } from '../../src/worker/instrumentsView';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';

afterEach(cleanup);
const w = createWorld({ mode: 'sandlåda', seed: 4, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES);
const view = buildView(w, 0, 'IDX');

describe('strategier', () => {
  const ks = [80, 85, 90, 95, 100, 105, 110, 115, 120];
  it('straddle är en köp- och en säljoption med samma lösen och förfall', () => {
    const legs = legsFor('X', 'straddle', ks, 10, 1);
    expect(legs).toHaveLength(2);
    const [a, b] = legs.map((l) => l.key.split(':'));
    expect(a[2]).toBe('C'); expect(b[2]).toBe('P'); expect(a[3]).toBe(b[3]); expect(a[4]).toBe(b[4]);
  });
  it('köpspread har begränsad vinst och förlust', () => {
    const legs = legsFor('X', 'kopspread', ks, 10, 1);
    const p = [0, 50, 200, 400].map((S) => payoffAtExpiry(legs, S, 100));
    expect(p[0]).toBeCloseTo(p[1], 6);
    expect(p[2]).toBeCloseTo(p[3], 6);
    expect(p[2]).toBeGreaterThan(p[0]);
  });
});

describe('flikar för instrument', () => {
  it('Derivat visar kedjan och köp skickar deriv-action', () => {
    const onAction = vi.fn(), onChain = vi.fn();
    render(<Derivat view={view} onAction={onAction} onChain={onChain} />);
    expect(onChain).toHaveBeenCalledWith('IDX');
    const buy = screen.getAllByRole('button', { name: /^Köp köpoption/ })[0];
    fireEvent.click(buy);
    expect(onAction.mock.calls[0][0]).toMatchObject({ type: 'deriv', accountId: 'p-af', qty: 1 });
    expect(onAction.mock.calls[0][0].key).toMatch(/^OPT:IDX:C:/);
  });
  it('Räntor visar avkastningskurvor för fem länder', () => {
    render(<Rantor view={view} onAction={() => {}} />);
    expect(document.querySelectorAll('.curve-line')).toHaveLength(5);
    expect(view.instruments.yieldCurves.SE).toHaveLength(3);
    expect(screen.getAllByText(/Statsobligation Sverige/).length).toBeGreaterThan(0);
  });
  it('Fonder kan starta egen fond', () => {
    const onAction = vi.fn();
    render(<Fonder view={view} onAction={onAction} />);
    fireEvent.input(screen.getByPlaceholderText('Raiderfonden'), { target: { value: 'Min fond' } });
    fireEvent.click(screen.getByText('Starta fonden'));
    expect(onAction).toHaveBeenCalledWith({ type: 'startFund', name: 'Min fond', seedSEK: 10_000_000 });
  });
  it('Bankpanelen visar kärnprimärkapital och nekar allokering som inte är 100 %', () => {
    const bank = w.companies.find((c) => c.sector === 'bank')!;
    const bv = bankView(w, bank.id)!;
    const op = vi.fn();
    render(<BankPanel bank={bv} currency="SEK" op={op} />);
    expect(screen.getAllByText(/Kärnprimärkapital/).length).toBeGreaterThan(0);
    fireEvent.input(screen.getByLabelText('Bolån (% av placeringarna)'), { target: { value: '90' } });
    expect(screen.getByText(/måste summera till 100 %/)).toBeTruthy();
    expect((screen.getByText('Spara allokering') as HTMLButtonElement).disabled).toBe(true);
  });
});
