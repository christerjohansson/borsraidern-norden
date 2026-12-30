// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import { createWorld } from '../../src/engine/world';
import { buildView, leaderboard } from '../../src/worker/protocol';
import { Larande } from '../../src/ui/Larande';
import { processGrade } from '../../src/engine/grade';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 73, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };

describe('processbetyget i gränssnittet', () => {
  it('Lärande visar betyget och delarna', () => {
    const w = createWorld(cfg);
    const v = buildView(w, 0);
    expect(v.learning.grade).toEqual(processGrade(w, 'p'));
    render(<Larande view={v} onAction={() => {}} />);
    const sec = screen.getByRole('region', { name: 'Processbetyg' });
    expect(sec.textContent).toMatch(/Spridning/);
    expect(sec.textContent).toMatch(/Risk/);
    expect(sec.textContent).toMatch(/Regler/);
    expect(sec.textContent).toMatch(new RegExp(`${v.learning.grade.total}`));
  });
  it('topplistan i lärarens livevy har processbetyget', () => {
    const w = createWorld(cfg);
    expect(leaderboard(w, {})[0].grade).toBe(processGrade(w, 'p').total);
  });
});
