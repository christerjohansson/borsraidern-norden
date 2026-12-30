// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { Valuation } from '../../src/ui/Valuation';
import { dcfValue } from '../../src/engine/valuation';

afterEach(cleanup);
const a = { revenue: 1000e6, margin: 0.1, taxRate: 0.206, netDebt: 200e6, shares: 100e6, growth: 0.03, requiredReturn: 0.08, reinvestment: 0.3 };

describe('värderingsverktyget i bolagsvyn', () => {
  it('visar prognosen och värdet per aktie mot kursen, och räknar om när spelaren ändrar', () => {
    render(<Valuation base={a} price={5} currency="SEK" />);
    const sec = screen.getByRole('region', { name: 'Värdera bolaget' });
    expect(sec.querySelectorAll('tbody tr')).toHaveLength(5);
    const v0 = dcfValue(a).perShare;
    expect(sec.textContent).toContain(v0.toFixed(2).replace('.', ','));
    fireEvent.input(screen.getByLabelText('Tillväxt per år (%)'), { target: { value: '8' } });
    const v1 = dcfValue({ ...a, growth: 0.08 }).perShare;
    expect(sec.textContent).toContain(v1.toFixed(2).replace('.', ','));
    expect(sec.textContent).toMatch(/över kursen|under kursen/);
    fireEvent.click(screen.getByText('Återställ'));
    expect(sec.textContent).toContain(v0.toFixed(2).replace('.', ','));
  });
});
