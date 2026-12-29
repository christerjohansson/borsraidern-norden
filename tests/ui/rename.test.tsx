// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import { NewGame } from '../../src/ui/NewGame';
import { APP_NAME, SLOGAN } from '../../src/ui/brand';
import { readTheme, saveTheme } from '../../src/ui/theme';
import { saveFileName } from '../../src/ui/Saves';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';

afterEach(() => cleanup());
beforeEach(() => localStorage.clear());

describe('Maktspelet', () => {
  it('startskärmen visar namnet och sloganen', () => {
    expect(APP_NAME).toBe('Maktspelet');
    expect(SLOGAN).toBe('Makt kostar. Vad är du beredd att betala?');
    render(<NewGame onStart={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Maktspelet');
    expect(screen.getByText(SLOGAN)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Börsraidern/);
  });
  it('temat från Börsraidern följer med och sparas under det nya namnet', () => {
    localStorage.setItem('borsraidern-tema', 'klassisk');
    expect(readTheme()).toBe('klassisk');
    saveTheme('modern');
    expect(localStorage.getItem('maktspelet-tema')).toBe('modern');
    expect(readTheme()).toBe('modern');
  });
  it('exporterade spel får det nya namnet', () => {
    expect(saveFileName(42)).toBe('maktspelet-dag-42.json');
  });
  it('välkomstnyheten använder det nya namnet', () => {
    const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'x' }, ALL_COMPANIES);
    expect(w.news[0].title).toBe('Välkommen till Maktspelet');
  });
});
