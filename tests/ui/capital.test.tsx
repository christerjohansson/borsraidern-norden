// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { Kapitalmarknad } from '../../src/ui/Kapitalmarknad';
import { DilemmaDialog } from '../../src/ui/DilemmaDialog';
import { Boardroom } from '../../src/ui/Boardroom';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { applyOutcome, openRound } from '../../src/engine/capital/startups';
import { makeDilemma } from '../../src/engine/capital/ethics';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { World } from '../../src/engine/types';

afterEach(cleanup);
const w0 = createWorld({ mode: 'sandlåda', seed: 91, startCapitalSEK: 1e10, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 40));
const c = w0.companies[0];
const owned: World = { ...w0, companies: w0.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)), accounts: w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.ceil(s.shares * 0.7), avgCost: 1 })) } : a)) };

describe('kapitalmarknad i gränssnittet', () => {
  it('teckning i en börsintroduktion skickar subscribe', () => {
    const st = w0.startups.find((s) => s.stage === 'C')!;
    const v = buildView(applyOutcome(w0, st.id, 'framgång'), 0);
    const onAction = vi.fn();
    render(<Kapitalmarknad view={v} onAction={onAction} />);
    fireEvent.click(screen.getByText('Teckna'));
    expect(onAction.mock.calls[0][0]).toMatchObject({ type: 'subscribe', ipoId: v.capital.ipos[0].id, accountId: 'p-af', qty: 1000 });
  });
  it('investering i en startup skickar invest', () => {
    const st = w0.startups[1];
    const v = buildView(openRound(w0, st.id), 0);
    const onAction = vi.fn();
    render(<Kapitalmarknad view={v} onAction={onAction} />);
    const first = v.capital.startups.find((x) => x.round)!;
    fireEvent.click(screen.getAllByText('Investera')[0]);
    expect(onAction).toHaveBeenCalledWith({ type: 'invest', startupId: first.id, amountSEK: 1_000_000 });
  });
  it('dilemmadialogen skickar spelarens val', () => {
    const w = makeDilemma(owned, 'muta');
    const onAction = vi.fn();
    render(<DilemmaDialog dilemma={w.dilemmas[0]} onAction={onAction} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByText('Tacka nej'));
    expect(onAction).toHaveBeenCalledWith({ type: 'dilemma', id: w.dilemmas[0].id, choice: 'avboja' });
  });
  it('styrelserummet visar emission, avknoppning, likvidation och VD-roll', () => {
    const onAction = vi.fn();
    render(<Boardroom view={buildView(owned, 0)} onAction={onAction} />);
    for (const t of ['Företrädesemission', 'Knoppa av', 'Utse mig till VD']) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getAllByText(/Likvidera/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Företrädesemission'));
    expect(onAction.mock.calls.at(-1)?.[0]).toMatchObject({ type: 'corp', op: { kind: 'rightsIssue' } });
  });
  it('vyn har en klocka', () => {
    expect(buildView(w0, 0).clock).toBe('17:30');
  });
});
