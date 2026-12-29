// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { makeDilemma } from '../../src/engine/capital/ethics';
import { ALL_COMPANIES } from '../../src/data/companies';
import { Join } from '../../src/ui/Join';
import { Shell } from '../../src/ui/modern/Shell';
import { DilemmaDialog } from '../../src/ui/DilemmaDialog';
import { navFor } from '../../src/ui/App';
import type { GameConfig } from '../../src/engine/types';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const cfg: GameConfig = { mode: 'sandlåda', seed: 4, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'x', room: true };
const H = [{ id: 'e1', name: 'Anna', color: '#f6ad55' }, { id: 'e2', name: 'Bo', color: '#63b3ed' }];

describe('flerspelare i gränssnittet', () => {
  it('anslutning med rumskod skickar join och sparar nyckeln i minnet', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ playerId: 'e1', key: 'a'.repeat(32), code: 'ABCDEF' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const onJoined = vi.fn();
    render(<Join server={location.origin} onJoined={onJoined} onBack={() => {}} />);
    expect((screen.getByLabelText('Adress') as HTMLInputElement).value).toBe(location.origin);
    fireEvent.input(screen.getByLabelText('Rumskod'), { target: { value: 'abc def' } });
    fireEvent.input(screen.getByLabelText('Namn'), { target: { value: 'Anna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anslut' }));
    await waitFor(() => expect(onJoined).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${location.origin}/join`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ code: 'ABCDEF', name: 'Anna' });
    expect(onJoined).toHaveBeenCalledWith({ server: location.origin, key: 'a'.repeat(32), playerId: 'e1' });
    // Nyckeln finns bara i minnet, inte i webbläsarens lagring.
    const stored = [...Object.values({ ...localStorage }), ...Object.values({ ...sessionStorage })].join(' ');
    expect(stored).not.toContain('a'.repeat(32));
  });

  it('fel rumskod visar serverns svar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Fel rumskod.', { status: 403 })));
    render(<Join server={location.origin} onJoined={() => {}} onBack={() => {}} />);
    fireEvent.input(screen.getByLabelText('Rumskod'), { target: { value: 'ZZZZZZ' } });
    fireEvent.input(screen.getByLabelText('Namn'), { target: { value: 'Anna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anslut' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Fel rumskod/);
  });

  it('tidskontrollerna är låsta för icke-värd och spelarlistan visar vem som är ansluten', () => {
    const w = createWorld(cfg, ALL_COMPANIES, H);
    const v = buildView(w, 0, null, 'e2', { isHost: false, online: { e1: true, e2: true } });
    render(<Shell view={v} page="oversikt" nav={navFor(v)} onPage={() => {}} onBack={() => {}} onForward={() => {}} canBack={false} canForward={false}
      onSpeed={() => {}} onSkip={() => {}} onSave={() => {}} onNew={() => {}} onTheme={() => {}} onSelect={() => {}} unreadNews={0} openTips={0}><p>innehåll</p></Shell>);
    const time = screen.getByRole('group', { name: 'Tid' });
    for (const b of time.querySelectorAll('button')) expect((b as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Värden styr tiden')).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Spelare i rummet' });
    expect(list.textContent).toMatch(/Anna/);
    expect(list.textContent).toMatch(/Bo \(du\)/);
    expect(list.querySelectorAll('[data-online="true"]')).toHaveLength(2);
  });

  it('dilemmat visar dagar kvar', () => {
    const w = makeDilemma(createWorld(cfg, ALL_COMPANIES, H), 'insider', 0.2, 'e1');
    const v = buildView({ ...w, day: w.day + 2 }, 0, null, 'e1');
    render(<DilemmaDialog dilemma={v.capital.dilemmas[0]} day={v.day} onAction={() => {}} />);
    expect(screen.getByText(/3 börsdagar kvar/)).toBeTruthy();
    expect(screen.queryByText(/spelet är pausat/i)).toBeNull();
  });
});
