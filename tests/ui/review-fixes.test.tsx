// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { OrderForm } from '../../src/ui/OrderForm';
import { Portfolio } from '../../src/ui/Portfolio';
import { CompanyView } from '../../src/ui/CompanyView';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { WorldView } from '../../src/worker/protocol';

afterEach(cleanup);
const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'T' }, ALL_COMPANIES.filter((c) => c.country === 'FI').slice(0, 3).concat(ALL_COMPANIES.slice(0, 2)));

describe('granskningsfynd i gränssnittet', () => {
  it('#3 portföljen visar utländska innehav i kronor', () => {
    const fi = w.companies.find((c) => c.currency === 'EUR')!;
    const w2 = { ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: [{ companyId: fi.id, cls: fi.shareClasses.find((s) => s.listed)!.cls, qty: 1000, avgCost: fi.price * w.macro.fx.EUR }] } : a)) };
    const v = buildView(w2, 0);
    expect(v.companies.find((c) => c.id === fi.id)!.fxToSEK).toBeCloseTo(w.macro.fx.EUR, 5);
    render(<Portfolio view={v} onAction={() => {}} onSelect={() => {}} />);
    const expected = Math.round(1000 * fi.price * w.macro.fx.EUR).toLocaleString('sv-SE');
    const norm = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, ' ');
    const table = norm(document.querySelector('.portfolio table')!.textContent!);
    expect(table).toContain(`${norm(expected)} kr`);
    expect(table).toContain('+0,0 %');
  });
  it('#4 Sälj utan innehav öppnar ingen blankning', () => {
    const v: WorldView = buildView(w, 0);
    const onOrder = vi.fn();
    render(<OrderForm company={v.companies[0]} accounts={v.myAccounts} onOrder={onOrder} />);
    fireEvent.click(screen.getByText('Sälj'));
    expect(onOrder).not.toHaveBeenCalled();
    expect(screen.getByText(/äger inga aktier/i)).toBeTruthy();
  });
  it('#6 budpriset följer med när ett annat bolag väljs', () => {
    const v = buildView(w, 0);
    const [a, b] = v.companies;
    const { rerender, container } = render(<CompanyView row={a} detail={null} view={v} onAction={() => {}} />);
    rerender(<CompanyView row={b} detail={null} view={v} onAction={() => {}} />);
    const input = container.querySelector('.bid input[type=number]') as HTMLInputElement;
    expect(Number(input.value)).toBeCloseTo(Math.round(b.price * 1.35 * 100) / 100, 2);
  });
});
