// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { RobotPanel } from '../../src/ui/RobotPanel';
import type { GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const holding = (): World => applyAction(applyAction(createWorld(cfg), { type: 'foundHolding', name: 'R AB' }).world, { type: 'holdingContribution', amountSEK: 5e8 }).world;

describe('robotpanelen', () => {
  it('syns inte utan holdingbolag', () => {
    const { container } = render(<RobotPanel view={buildView(createWorld(cfg), 0)} onAction={() => {}} />);
    expect(container.textContent).toBe('');
  });
  it('köper en robot med vald strategi och gränser', () => {
    const onAction = vi.fn();
    render(<RobotPanel view={buildView(holding(), 0)} onAction={onAction} />);
    expect(screen.getByText(/250 000 kr/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Strategi'), { target: { value: 'balans' } });
    fireEvent.input(screen.getByLabelText('Andel av kassan (%)'), { target: { value: '40' } });
    fireEvent.input(screen.getByLabelText('Stoppförlust (%)'), { target: { value: '20' } });
    fireEvent.click(screen.getByText('Köp roboten'));
    expect(onAction).toHaveBeenCalledWith({ type: 'robot', op: 'buy', strategy: 'balans', cashShare: 0.4, stopLoss: 0.2 });
  });
  it('visar status, avkastning mot index och senaste affärer, och kan stängas av', () => {
    let w = applyAction(holding(), { type: 'robot', op: 'buy', strategy: 'varde', cashShare: 0.5, stopLoss: 0.15 }).world;
    for (let i = 0; i < 6; i++) w = stepDay(w);
    const v = buildView(w, 0);
    expect(v.robot!.strategy).toBe('varde');
    const onAction = vi.fn();
    render(<RobotPanel view={v} onAction={onAction} />);
    expect(screen.getByRole('heading').textContent).toContain('Värdejägaren');
    expect(screen.getByText(/Nordenindex/)).toBeTruthy();
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1);
    fireEvent.click(screen.getByText('Stäng av roboten'));
    expect(onAction).toHaveBeenCalledWith({ type: 'robot', op: 'stop' });
  });
});
