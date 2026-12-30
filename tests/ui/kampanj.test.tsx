// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { createWorld } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { NewGame } from '../../src/ui/NewGame';
import { CampaignEnd } from '../../src/ui/CampaignEnd';
import { passedChapters, markPassed, chapterConfig } from '../../src/ui/campaignProgress';
import type { GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
beforeEach(() => localStorage.clear());
const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e7, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test', campaign: { chapter: 'tandsticksimperiet' } };

describe('kampanjen i gränssnittet', () => {
  it('Nytt spel visar kapitlen; bara det första är öppet från början', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    const list = screen.getByRole('list', { name: 'Kampanjens kapitel' });
    const buttons = list.querySelectorAll('button');
    expect(buttons).toHaveLength(7);
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(false);
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(buttons[0]);
    expect(onStart.mock.calls[0][0].campaign).toEqual({ chapter: 'tandsticksimperiet' });
  });

  it('ett klarat kapitel öppnar nästa', () => {
    markPassed('tandsticksimperiet');
    expect(passedChapters()).toEqual(['tandsticksimperiet']);
    render(<NewGame onStart={() => {}} />);
    const buttons = screen.getByRole('list', { name: 'Kampanjens kapitel' }).querySelectorAll('button');
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(false);
    expect((buttons[2] as HTMLButtonElement).disabled).toBe(true);
    expect(chapterConfig('ranta500', 'Anna', 5).campaign).toEqual({ chapter: 'ranta500' });
  });

  it('kapitlets slut visar resultatet, sparar framsteget och startar nästa kapitel', () => {
    const w0 = createWorld(cfg);
    const w: World = { ...w0, campaignResult: { chapter: 'tandsticksimperiet', passed: true, me: 0.1, index: 0.02, banned: false }, status: 'mål_uppnått' };
    const onStart = vi.fn();
    render(<CampaignEnd view={buildView(w, 0)} onStart={onStart} />);
    expect(screen.getByRole('dialog').textContent).toMatch(/klarat/);
    expect(passedChapters()).toContain('tandsticksimperiet');
    fireEvent.click(screen.getByText('Nästa kapitel: Räntan 500 procent'));
    expect(onStart.mock.calls[0][0].campaign).toEqual({ chapter: 'ranta500' });
  });

  it('ett kapitel som inte klarades kan spelas om', () => {
    const w0 = createWorld(cfg);
    const w: World = { ...w0, campaignResult: { chapter: 'tandsticksimperiet', passed: false, me: -0.1, index: 0.02, banned: false }, status: 'förlorat' };
    const onStart = vi.fn();
    render(<CampaignEnd view={buildView(w, 0)} onStart={onStart} />);
    expect(screen.queryByText(/Nästa kapitel/)).toBeNull();
    fireEvent.click(screen.getByText('Försök igen'));
    expect(onStart.mock.calls[0][0].campaign).toEqual({ chapter: 'tandsticksimperiet' });
    expect(passedChapters()).toEqual([]);
  });

  it('vyn har kapitlets titel, tid och slutdag', () => {
    const v = buildView(createWorld(cfg), 0);
    expect(v.campaign).toMatchObject({ chapter: 'tandsticksimperiet', title: 'Tändsticksimperiet', era: '1929–1932' });
    expect(v.campaign!.endDay).toBeGreaterThan(100);
  });
});

import { Newspaper } from '../../src/ui/Newspaper';
describe('tidstypisk Börsposten', () => {
  it('visar kapitlets titel och tid i tidningshuvudet', () => {
    render(<Newspaper view={buildView(createWorld(cfg), 0)} onSelect={() => {}} />);
    expect(document.querySelector('.np-dateline')!.textContent).toContain('Tändsticksimperiet, 1929–1932');
  });
});
