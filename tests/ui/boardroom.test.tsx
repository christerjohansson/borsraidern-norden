// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { Boardroom } from '../../src/ui/Boardroom';
import { HoldingPanel } from '../../src/ui/HoldingPanel';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { applyAction } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import { GLOSSARY } from '../../src/data/glossary';
import { TABS_FOR } from '../../src/ui/App';

afterEach(cleanup);
const base = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.filter((c) => c.country === 'SE').slice(120, 125));
const c = base.companies[0];
const controlled = { ...base, companies: base.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)),
  accounts: base.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.filter((s) => s.listed).map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.floor(s.shares * 0.8), avgCost: 1 })) } : a)) };

describe('Styrelserum', () => {
  it('fliken visas bara när spelaren kontrollerar ett bolag', () => {
    expect(TABS_FOR(buildView(base, 0)).some((t) => t.id === 'styrelse')).toBe(false);
    expect(TABS_FOR(buildView(controlled, 0)).some((t) => t.id === 'styrelse')).toBe(true);
  });
  it('FoU-reglaget skickar en styrelseåtgärd med valt värde', () => {
    const onAction = vi.fn();
    render(<Boardroom view={buildView(controlled, 0)} onAction={onAction} />);
    fireEvent.input(screen.getByLabelText('FoU-budget (% av omsättningen)'), { target: { value: '12' } });
    fireEvent.click(screen.getByText('Spara budgetar'));
    const call = onAction.mock.calls.find((x) => x[0].op?.kind === 'rdBudget');
    expect(call?.[0]).toMatchObject({ type: 'corp', actor: 'p', companyId: c.id, op: { kind: 'rdBudget', pct: 0.12 } });
  });
});

describe('Holdingbolag', () => {
  it('visar 3:12-skatten för en utdelning', () => {
    const w = applyAction(base, { type: 'foundHolding', name: 'Test AB' }).world;
    render(<HoldingPanel view={buildView(w, 0)} onAction={() => {}} />);
    fireEvent.input(screen.getByLabelText('Belopp till eller från holdingbolaget (kr)'), { target: { value: '322400' } });
    const norm = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, ' ');
    expect(norm(document.body.textContent!)).toContain('64 480 kr');
  });
  it('kan grundas från portföljen', () => {
    const onAction = vi.fn();
    render(<HoldingPanel view={buildView(base, 0)} onAction={onAction} />);
    fireEvent.input(screen.getByLabelText('Holdingbolagets namn'), { target: { value: 'Raider Invest AB' } });
    fireEvent.click(screen.getByText('Grunda holdingbolag (25 000 kr)'));
    expect(onAction.mock.calls[0][0]).toEqual({ type: 'foundHolding', name: 'Raider Invest AB' });
  });
});

describe('Ordlista', () => {
  it('har minst 80 begrepp', () => expect(Object.keys(GLOSSARY).length).toBeGreaterThanOrEqual(80));
});
