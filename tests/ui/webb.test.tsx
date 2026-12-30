// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { NewGame } from '../../src/ui/NewGame';
import { WebbSlut, FULLVERSION_URL } from '../../src/ui/WebbSlut';
import { Market } from '../../src/ui/Market';
import { navFor } from '../../src/ui/App';
import { handleMessage, initialState, type WorldView } from '../../src/worker/protocol';
import { ALL_COMPANIES } from '../../src/data/companies';
import { webbBolag } from '../../src/edition';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' };

function viewAt(days: number, limit: number): WorldView {
  let s = handleMessage(initialState(webbBolag(ALL_COMPANIES).slice(0, 20), limit), { t: 'new', cfg }).state;
  const r = handleMessage(s, { t: 'tick', days });
  s = r.state;
  const snap = r.out.find((o) => o.t === 'snapshot');
  if (!snap || snap.t !== 'snapshot') throw new Error('ingen ögonblicksbild');
  return snap.view;
}

describe('Nytt spel i webbversionen', () => {
  it('visar vad webbversionen innehåller och länkar till fullversionen', () => {
    render(<NewGame onStart={() => {}} webb />);
    expect(screen.getByText(/Webbversionen/)).toBeTruthy();
    const link = screen.getByRole('link', { name: /Ladda ner fullversionen/ });
    expect(link.getAttribute('href')).toBe(FULLVERSION_URL);
  });
  it('har ingen sparning, ingen startkod och ingen lärarvy', () => {
    render(<NewGame onStart={() => {}} onOpenSaves={() => {}} onTeacher={() => {}} webb />);
    expect(screen.queryByText('Ladda sparat spel')).toBeNull();
    expect(screen.queryByText('Lärarvy')).toBeNull();
    expect(screen.queryByLabelText('Startkod')).toBeNull();
  });
  it('startar en sandlåda utan mål, eftersom spelet bara varar ett år', () => {
    let cfg0: GameConfig | undefined;
    render(<NewGame onStart={(c) => { cfg0 = c; }} webb />);
    expect(screen.queryByLabelText('Mål')).toBeNull();
    fireEvent.click(screen.getByText('Starta spelet'));
    expect(cfg0?.mode).toBe('sandlåda');
    expect(cfg0?.goal).toBeUndefined();
  });
  it('fullversionen visar inte rutan', () => {
    render(<NewGame onStart={() => {}} />);
    expect(screen.queryByText(/Webbversionen/)).toBeNull();
  });
});

describe('slutet på webbversionen', () => {
  it('visas när spelåret är slut, med förmögenhet och nedladdning', () => {
    render(<WebbSlut view={viewAt(5, 3)} slutDag={3} />);
    expect(screen.getByRole('dialog', { name: /Ditt år på börsen är slut/ })).toBeTruthy();
    expect(screen.getByText(/förmögenhet/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Ladda ner fullversionen/ }).getAttribute('href')).toBe(FULLVERSION_URL);
  });
  it('visas inte innan året är slut', () => {
    render(<WebbSlut view={viewAt(1, 3)} slutDag={3} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('bara svenska bolag', () => {
  it('Marknad visar inget landsfilter när alla bolag är från samma land', () => {
    const v = viewAt(0, 3);
    render(<Market companies={v.companies} onSelect={() => {}} />);
    expect(screen.queryByLabelText('Land')).toBeNull();
  });
  it('Nordenkartan försvinner ur menyn när bara ett land finns', () => {
    expect(navFor(viewAt(0, 3)).some((i) => i.id === 'karta')).toBe(false);
  });
});
