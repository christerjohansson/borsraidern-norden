// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { createWorld, applyAction } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { MittBolag } from '../../src/ui/MittBolag';
import { BankPanel } from '../../src/ui/BankPanel';
import { navFor } from '../../src/ui/App';
import { minCapitalSEK } from '../../src/engine/ownCompanies';
import type { GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 53, startCapitalSEK: 3e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const holding = (cash: number): World => applyAction(applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world, { type: 'holdingContribution', amountSEK: cash }).world;

describe('Mitt bolag', () => {
  it('finns i menyn när man har ett holdingbolag', () => {
    expect(navFor(buildView(createWorld(cfg), 0)).some((i) => i.id === 'mittbolag')).toBe(false);
    expect(navFor(buildView(holding(1e6), 0)).some((i) => i.id === 'mittbolag')).toBe(true);
  });

  it('under gränsen visas hur mycket som fattas och formuläret är låst', () => {
    render(<MittBolag view={buildView(holding(1e7), 0)} onAction={() => {}} onGo={() => {}} />);
    expect(screen.getByText(/25 Mkr/)).toBeTruthy();
    expect((screen.getByText('Bilda bolaget') as HTMLButtonElement).disabled).toBe(true);
  });

  it('bildar ett bolag med vald typ, namn, bransch och kapital', () => {
    const onAction = vi.fn();
    render(<MittBolag view={buildView(holding(5e7), 0)} onAction={onAction} onGo={() => {}} />);
    fireEvent.change(screen.getByLabelText('Bolagstyp'), { target: { value: 'operativ' } });
    fireEvent.input(screen.getByLabelText('Bolagets namn'), { target: { value: 'Verkstaden AB' } });
    fireEvent.change(screen.getByLabelText('Bransch'), { target: { value: 'fordon' } });
    fireEvent.input(screen.getByLabelText('Kapital (Mkr)'), { target: { value: '20' } });
    fireEvent.click(screen.getByText('Bilda bolaget'));
    expect(onAction).toHaveBeenCalledWith({ type: 'formCompany', kind: 'operativ', name: 'Verkstaden AB', sector: 'fordon', capitalSEK: 2e7 });
  });

  it('visar egna bolag med vd-kandidater, styrelse och notering', () => {
    let w = holding(4e8);
    w = applyAction(w, { type: 'formCompany', kind: 'operativ', name: 'Verkstaden AB', sector: 'verkstad', capitalSEK: 3e8 }).world;
    const v = buildView(w, 0);
    const c = v.own!.companies[0];
    expect(c.candidates).toHaveLength(3);
    const onAction = vi.fn(), onGo = vi.fn();
    render(<MittBolag view={v} onAction={onAction} onGo={onGo} />);
    expect(screen.getByRole('heading', { name: /Verkstaden AB/ })).toBeTruthy();
    fireEvent.click(screen.getAllByText('Anställ')[2]);
    expect(onAction).toHaveBeenCalledWith({ type: 'hireCeo', companyId: c.id, index: 2 });
    fireEvent.change(screen.getByLabelText('Antal ledamöter'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Ordförande'), { target: { value: 'ledamot' } });
    fireEvent.click(screen.getByText('Utse styrelsen'));
    expect(onAction).toHaveBeenCalledWith({ type: 'setBoard', companyId: c.id, size: 5, chair: 'ledamot' });
    fireEvent.change(screen.getByLabelText('Andel som säljs vid noteringen'), { target: { value: '0.3' } });
    fireEvent.click(screen.getByText('Notera bolaget'));
    expect(onAction).toHaveBeenCalledWith({ type: 'listOwnCompany', companyId: c.id, share: 0.3 });
    fireEvent.click(screen.getByText('Öppna i styrelserummet'));
    expect(onGo).toHaveBeenCalledWith('styrelse');
  });

  it('visar tillståndets status för en ny bank', () => {
    let w = holding(2e8);
    w = applyAction(w, { type: 'formCompany', kind: 'bank', name: 'Min Bank AB', capitalSEK: minCapitalSEK(w, 'bank') * 1.1 }).world;
    render(<MittBolag view={buildView(w, 0)} onAction={() => {}} onGo={() => {}} />);
    expect(screen.getByText(/tillstånd.*dag 60/i)).toBeTruthy();
  });
});

describe('bank- och försäkringspanelen', () => {
  it('försäkringsbolaget visar solvenskvot och sparar sina inställningar', () => {
    let w = holding(2e8);
    w = applyAction(w, { type: 'formCompany', kind: 'forsakring', name: 'Min Försäkring AB', capitalSEK: minCapitalSEK(w, 'forsakring') * 1.5 }).world;
    const row = buildView(w, 0).boardroom.find((b) => b.name === 'Min Försäkring AB')!;
    const op = vi.fn();
    render(<BankPanel bank={row.bank!} currency="SEK" op={op} />);
    expect(screen.getByText(/Solvenskvot/)).toBeTruthy();
    expect(screen.queryByText(/Kärnprimärkapital/)).toBeNull();
    fireEvent.input(screen.getByLabelText('Underwriting-takt (% per år)'), { target: { value: '20' } });
    fireEvent.input(screen.getByLabelText('Premienivå (%)'), { target: { value: '90' } });
    fireEvent.click(screen.getByText('Spara försäkringsinställningarna'));
    expect(op).toHaveBeenCalledWith({ kind: 'insurancePolicy', settings: { pace: 0.2, premium: 0.9, reinsurance: 0, equities: 0, prudence: 1 } });
  });
  it('banken kan ändra inlåningsräntan', () => {
    let w = holding(2e8);
    w = applyAction(w, { type: 'formCompany', kind: 'bank', name: 'Min Bank AB', capitalSEK: minCapitalSEK(w, 'bank') * 1.1 }).world;
    const row = buildView(w, 0).boardroom.find((b) => b.name === 'Min Bank AB')!;
    const op = vi.fn();
    render(<BankPanel bank={row.bank!} currency="SEK" op={op} />);
    fireEvent.input(screen.getByLabelText('Inlåningsränta mot den vanliga (procentenheter)'), { target: { value: '0.5' } });
    fireEvent.click(screen.getByText('Spara inlåningsräntan'));
    expect(op).toHaveBeenCalledWith({ kind: 'depositRate', spread: 0.005 });
  });
});
