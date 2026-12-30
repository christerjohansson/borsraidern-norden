// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { createWorld } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { navFor } from '../../src/ui/App';
import { NewGame } from '../../src/ui/NewGame';
import { SaverPanel } from '../../src/ui/SaverPanel';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 83, startCapitalSEK: 10_000, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test', saver: { monthlySEK: 1000, fund: 'FND:fnd-norden' } };

describe('sparläget i gränssnittet', () => {
  it('Nytt spel kan starta sparläget', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    fireEvent.click(screen.getByLabelText('Sparläge'));
    fireEvent.click(screen.getByText('Starta spelet'));
    const c = onStart.mock.calls[0][0] as GameConfig;
    expect(c.saver).toEqual({ monthlySEK: 1000, fund: 'FND:fnd-norden' });
    expect(c.aiCount).toBe(0);
    expect(c.startCapitalSEK).toBe(10_000);
  });
  it('menyn visar bara det som behövs för att spara', () => {
    const ids = navFor(buildView(createWorld(cfg), 0)).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['oversikt', 'portfolj', 'fonder', 'larande', 'borsposten']));
    for (const no of ['uppkop', 'derivat', 'kapital', 'styrelse', 'agarkarta', 'motspelare', 'tillsyn']) expect(ids).not.toContain(no);
  });
  it('sparpanelen visar insatt och värde och ändrar månadsbeloppet', () => {
    const onAction = vi.fn();
    const v = buildView(createWorld(cfg), 0);
    expect(v.saver).toMatchObject({ monthlySEK: 1000, fund: 'FND:fnd-norden', depositedSEK: 10_000 });
    render(<SaverPanel view={v} onAction={onAction} />);
    fireEvent.input(screen.getByLabelText('Månadssparande (kr)'), { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText('Fond'), { target: { value: 'FND:fnd-ranta' } });
    fireEvent.click(screen.getByText('Spara inställningen'));
    expect(onAction).toHaveBeenCalledWith({ type: 'saverSettings', monthlySEK: 2000, fund: 'FND:fnd-ranta' });
  });
});
