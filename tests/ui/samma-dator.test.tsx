// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { createWorld } from '../../src/engine/world';
import { endTurn, HOTSEAT_IDS } from '../../src/engine/hotseat';
import { buildView } from '../../src/worker/protocol';
import { NewGame } from '../../src/ui/NewGame';
import { endTurnLabel, genitive, Handover, HotseatEnd } from '../../src/ui/Hotseat';
import type { GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 92, startCapitalSEK: 1e7, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Ada', hotseat: { seats: ['Ada', 'Bo', 'Cia'].map((name, i) => ({ id: HOTSEAT_IDS[i], name, color: '#336699' })), years: 1, turnDays: 63 } };
const view = (w: World) => buildView(w, 0, null, w.hotseat!.active);

describe('flera vid samma dator i gränssnittet', () => {
  it('Nytt spel tar emot 2–4 namn', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    fireEvent.click(screen.getByLabelText('Flera vid samma dator'));
    fireEvent.click(screen.getByText('Lägg till spelare'));
    ['Ada', 'Bo', 'ada'].forEach((n, i) => fireEvent.input(screen.getByLabelText(`Namn på spelare ${i + 1}`), { target: { value: n } }));
    fireEvent.click(screen.getByText('Starta spelet'));
    expect(onStart).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/samma namn/);
    fireEvent.input(screen.getByLabelText('Namn på spelare 3'), { target: { value: 'Cia' } });
    fireEvent.click(screen.getByText('Starta spelet'));
    const c = onStart.mock.calls[0][0] as GameConfig;
    expect(c.hotseat!.seats.map((s) => [s.id, s.name])).toEqual([['p', 'Ada'], ['p2', 'Bo'], ['p3', 'Cia']]);
    expect(c.hotseat).toMatchObject({ years: 1, turnDays: 21 });
  });
  it('överlämningen visar namnet men inga belopp', () => {
    const v = view(endTurn(createWorld(cfg)));
    const { container } = render(<Handover view={v} onReady={() => {}} />);
    expect(container.textContent).toContain('Bos tur');
    expect(document.activeElement?.textContent).toBe('Jag är Bo, börja');
    cleanup();
    expect(render(<Handover view={v} first onReady={() => {}} />).container.textContent).not.toContain('Dina affärer');
    expect(container.textContent).not.toMatch(/\d{2,}|kr\b/);
  });
  it('namn böjs rätt', () => expect(['Bo', 'Lars', 'Alex', 'Spelare 3'].map(genitive)).toEqual(['Bos', 'Lars', 'Alex', 'Spelare 3:s']));
  it('knappen säger vem som är nästa, eller hur länge tiden går', () => {
    let w = createWorld(cfg);
    expect(endTurnLabel(view(w))).toBe('Klar – nästa är Bo');
    w = endTurn(endTurn(w));
    expect(endTurnLabel(view(w))).toBe('Klar – tiden går ett kvartal');
  });
  it('slutet visar vinnaren i varje kategori', () => {
    let w = createWorld(cfg);
    w = { ...w, accounts: w.accounts.map((a) => (a.id === 'p3-af' ? { ...a, cashSEK: 3e7 } : a)) };
    for (let i = 0; i < 12; i++) w = endTurn(w);
    render(<HotseatEnd view={view(w)} onContinue={() => {}} onNew={() => {}} />);
    const d = screen.getByRole('dialog');
    expect(d.textContent).toContain('Cia vann');
    for (const t of ['Störst förmögenhet', 'Bästa affär', 'Mest makt', 'Bästa beslut']) expect(d.textContent).toContain(t);
    expect(d.textContent).toContain('Ingen vinnare');
  }, 60_000);
});
