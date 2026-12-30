// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { portraitId, portraitUrl, PORTRAIT_IDS } from '../../src/media/portraits';
import { PlayerMark } from '../../src/ui/PlayerMark';
import { createWorld } from '../../src/engine/world';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 1, startCapitalSEK: 1e6, aiCount: 4, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };

describe('porträtt av motspelarna', () => {
  it('varje motspelare i spelet har ett porträtt-id', () => {
    const w = createWorld(cfg);
    for (const p of w.players.filter((x) => !x.isHuman)) expect(portraitId(p.name), p.name).toMatch(/^person-/);
  });

  it('de levererade porträtten hittas', () => {
    expect(portraitUrl('Baronessan von Börs')).toBeTruthy();
    expect(portraitUrl('Värdekapital Norrsken')).toBeTruthy();
    expect(portraitUrl('Sixten Spekulant')).toBeTruthy();
  });

  it('ett saknat porträtt ger ingen bild', () => {
    expect(portraitUrl('Industrigruppen Fjällhöjd')).toBeUndefined();
    expect(portraitUrl('Test')).toBeUndefined();
  });

  it('visar porträttet som rund bild med spelarens färg som ram', () => {
    const { container } = render(<PlayerMark name="Baronessan von Börs" color="#e53e3e" />);
    const img = container.querySelector('img.portrait') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute('alt')).toBe('');
    expect(img.style.borderColor).toBeTruthy();
  });

  it('visar en platshållare med ikon för en motspelare vars porträtt inte är klart', () => {
    const { container } = render(<PlayerMark name="Industrigruppen Fjällhöjd" color="#805ad5" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.portrait-saknas svg')).toBeTruthy();
  });

  it('visar en färgprick för en spelare som inte har något porträtt', () => {
    const { container } = render(<PlayerMark name="Test" color="#123456" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.swatch')).toBeTruthy();
  });

  it('bildprompterna har en prompt för varje porträtt-id', () => {
    const doc = readFileSync('docs/bildprompter.md', 'utf8');
    for (const id of PORTRAIT_IDS) expect(doc, id).toContain(`### ${id} `);
  });
});

import { fireEvent, screen } from '@testing-library/preact';
import { vi } from 'vitest';
import { NewGame } from '../../src/ui/NewGame';
describe('motspelare i Nytt spel', () => {
  it('visar de dragna motspelarna, kan dra nya och skickar dem med i konfigurationen', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    fireEvent.change(screen.getByLabelText('Motspelare'), { target: { value: '5' } });
    const list = () => Array.from(screen.getByLabelText('Dina motspelare').querySelectorAll('li')).map((li) => li.textContent);
    expect(list()).toHaveLength(5);
    const first = list().join();
    let changed = false;
    for (let i = 0; i < 5 && !changed; i++) { fireEvent.click(screen.getByText('Dra nya motspelare')); changed = list().join() !== first; }
    expect(changed).toBe(true);
    fireEvent.click(screen.getByText('Starta spelet'));
    const cfg = onStart.mock.calls[0][0];
    expect(cfg.aiCount).toBe(5);
    expect(cfg.personas).toHaveLength(5);
  });
});
