// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { createWorld } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { Shell } from '../../src/ui/modern/Shell';
import { navFor } from '../../src/ui/App';

afterEach(cleanup);
describe('menyn på små skärmar', () => {
  it('öppnas med knappen och stängs när en sida väljs', () => {
    const v = buildView(createWorld({ mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }), 0);
    const onPage = vi.fn(), f = () => {};
    const { container } = render(<Shell view={v} page="oversikt" nav={navFor(v)} onPage={onPage} onBack={f} onForward={f} canBack={false} canForward={false} onSpeed={f} onSkip={f} onNew={f} onSelect={f} unreadNews={0} openTips={0}>x</Shell>);
    const side = container.querySelector('.mx-side')!;
    expect(side.getAttribute('data-open')).toBe('false');
    fireEvent.click(screen.getByText('Meny'));
    expect(side.getAttribute('data-open')).toBe('true');
    expect(screen.getByText('Stäng').getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByText('Marknad'));
    expect(onPage).toHaveBeenCalledWith('marknad');
    expect(side.getAttribute('data-open')).toBe('false');
  });
});
