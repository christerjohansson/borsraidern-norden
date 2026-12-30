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
  });
  it('temat sparas och läses under maktspelet-tema', () => {
    expect(readTheme()).toBe('modern');
    saveTheme('klassisk');
    expect(localStorage.getItem('maktspelet-tema')).toBe('klassisk');
    expect(readTheme()).toBe('klassisk');
  });
  it('inget i koden refererar till det gamla namnet', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const old = new RegExp(['bors', 'raidern'].join(''), 'i');
    const hits = [...walk('src'), ...walk('server'), ...walk('docs'), ...walk('site'), 'README.md', 'CHANGELOG.md', 'index.html', 'package.json']
      .filter((p) => /\.(ts|tsx|md|json|html|css|js)$/.test(p) && old.test(readFileSync(p, 'utf8').normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
    expect(hits).toEqual([]);
  });
  it('exporterade spel får det nya namnet', () => {
    expect(saveFileName(42)).toBe('maktspelet-dag-42.json');
  });
  it('välkomstnyheten använder det nya namnet', () => {
    const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'x' }, ALL_COMPANIES);
    expect(w.news[0].title).toBe('Välkommen till Maktspelet');
  });
});
