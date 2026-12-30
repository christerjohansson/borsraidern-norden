// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { MoneyMove } from '../../src/ui/MoneyMove';
import type { WorldView } from '../../src/worker/protocol';

afterEach(cleanup);
const acc = (id: string, type: string, cashSEK: number, label: string) => ({ id, type, cashSEK, label, ownerId: 'p', loanSEK: 0, positions: [], derivs: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0, ownerDividendYTD: 0, valueSEK: cashSEK, ltv: 0, maxLtv: 0, marginCall: false, borrowRoom: 0 });
const view = (withHolding = true) => ({
  myAccounts: [acc('p-af', 'AF', 1_000_000, 'AF-konto'), acc('p-isk', 'ISK', 400_000, 'ISK'), acc('p-kf', 'KF', 0, 'Kapitalförsäkring'), ...(withHolding ? [acc('p-holding', 'HOLDING', 2_000_000, 'Mitt Holding AB')] : [])],
}) as unknown as WorldView;
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('flytta pengar mellan konton', () => {
  it('flyttar från AF till ISK med en tydlig knapp', () => {
    const onAction = vi.fn();
    render(<MoneyMove view={view()} onAction={onAction} />);
    pick('Från', 'p-af'); pick('Till', 'p-isk');
    fireEvent.input(screen.getByLabelText('Belopp (kr)'), { target: { value: '250000' } });
    const btn = screen.getByRole('button', { name: 'Flytta 250 000 kr från AF-konto till ISK' });
    fireEvent.click(btn);
    expect(onAction).toHaveBeenCalledWith({ type: 'transfer', fromAccountId: 'p-af', toAccountId: 'p-isk', amountSEK: 250000 });
  });
  it('100 % väljer hela saldot på från-kontot', () => {
    const onAction = vi.fn();
    render(<MoneyMove view={view()} onAction={onAction} />);
    pick('Från', 'p-isk'); pick('Till', 'p-af');
    fireEvent.click(screen.getByRole('button', { name: '100 %' }));
    fireEvent.click(screen.getByRole('button', { name: 'Flytta 400 000 kr från ISK till AF-konto' }));
    expect(onAction).toHaveBeenCalledWith({ type: 'transfer', fromAccountId: 'p-isk', toAccountId: 'p-af', amountSEK: 400000 });
  });
  it('till holdingbolaget blir det ett tillskott', () => {
    const onAction = vi.fn();
    render(<MoneyMove view={view()} onAction={onAction} />);
    pick('Från', 'p-af'); pick('Till', 'p-holding');
    fireEvent.input(screen.getByLabelText('Belopp (kr)'), { target: { value: '100000' } });
    fireEvent.click(screen.getByRole('button', { name: /Skjut till 100 000 kr till Mitt Holding AB/ }));
    expect(onAction).toHaveBeenCalledWith({ type: 'holdingContribution', amountSEK: 100000 });
  });
  it('från holdingbolaget blir det en utdelning med förhandsvisad skatt', () => {
    const onAction = vi.fn();
    render(<MoneyMove view={view()} onAction={onAction} />);
    pick('Från', 'p-holding');
    fireEvent.input(screen.getByLabelText('Belopp (kr)'), { target: { value: '100000' } });
    expect(screen.getByText(/3:12-reglerna/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Ta utdelning 100 000 kr från Mitt Holding AB till AF-konto/ }));
    expect(onAction).toHaveBeenCalledWith({ type: 'holdingDividend', amountSEK: 100000 });
  });
  it('samma konto kan inte väljas som till-konto', () => {
    render(<MoneyMove view={view()} onAction={() => {}} />);
    pick('Från', 'p-af');
    const to = screen.getByLabelText('Till') as HTMLSelectElement;
    expect([...to.options].some((o) => o.value === 'p-af')).toBe(false);
  });
});
