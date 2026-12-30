// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { Motspelare } from '../../src/ui/Motspelare';
import { Newspaper } from '../../src/ui/Newspaper';
import { navFor } from '../../src/ui/App';
import type { GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 2, startCapitalSEK: 1e8, aiCount: 3, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test', personas: ['person-baronessan', 'person-kjaer', 'person-thorsson'] };

function world(): World {
  const w = createWorld(cfg);
  return { ...w, players: w.players.map((p) => (p.id === 'ai1' ? { ...p, ai: { ...p.ai!, grudge: { [HUMAN_ID]: 2 } } } : p)) };
}

describe('motspelarsidan', () => {
  it('visar varje motspelare med person, hemland, stil, kännetecken och agg', () => {
    const v = buildView(world(), 0);
    const r = v.players.find((p) => p.id === 'ai2')!;
    expect(r.personaId).toBe('person-kjaer');
    expect(r.home).toBe('DK');
    render(<Motspelare view={v} />);
    expect(screen.getByText('Mette Kjær')).toBeTruthy();
    expect(screen.getByText(/Danmark/)).toBeTruthy();
    expect(screen.getByText('Köper in sig och kräver ny styrelse')).toBeTruthy();
    expect(screen.getByText('Einar Thorsson')).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    const baron = screen.getAllByRole('article')[0];
    expect(baron.textContent).toMatch(/arg på dig/i);
  });
  it('finns i menyn när det finns motspelare', () => {
    expect(navFor(buildView(world(), 0)).some((i) => i.id === 'motspelare')).toBe(true);
    expect(navFor(buildView(createWorld({ ...cfg, aiCount: 0 }), 0)).some((i) => i.id === 'motspelare')).toBe(false);
  });
  it('Börsposten visar personen bakom en nyhet', () => {
    const w = world();
    const ww: World = { ...w, news: [...w.news, { day: 0, title: 'Möt Mette Kjær', body: 'Intervju.', tone: 'regel', person: 'ai2' }] };
    render(<Newspaper view={buildView(ww, 0)} onSelect={() => {}} />);
    expect(screen.getByLabelText('Börsposten, förstasidan').querySelector('.np-person')!.textContent).toContain('Mette Kjær');
  });
});
