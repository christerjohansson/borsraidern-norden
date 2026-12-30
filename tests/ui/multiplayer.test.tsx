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
import { LeftPane } from '../../src/ui/LeftPane';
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

import { CeoPanel } from '../../src/ui/CeoPanel';
import { TeacherLive } from '../../src/ui/TeacherLive';
import { teacherKey, saveSeat, savedSeat, clearSeat } from '../../src/ui/roomSession';
import { serverTransport } from '../../src/worker/client';

describe('rättningar efter granskningen i gränssnittet', () => {
  it('I6: riktad emission i ett spelrum går till spelarens eget AF-konto', () => {
    let w = createWorld(cfg, ALL_COMPANIES, H);
    const c = w.companies.find((x) => x.status === 'listed' && x.list === 'Large')!;
    w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'e2' } : x)), accounts: w.accounts.map((a) => (a.id === 'e2-af' ? { ...a, positions: [{ companyId: c.id, cls: c.shareClasses[0].cls, qty: c.shareClasses.reduce((s, k) => s + k.shares, 0), avgCost: 1 }] } : a)) };
    const v = buildView(w, 0, null, 'e2');
    const b = v.boardroom.find((x) => x.companyId === c.id)!;
    const op = vi.fn();
    render(<CeoPanel b={b} view={v} op={op} onAction={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Riktad emission/ }));
    expect(op.mock.calls[0][0]).toMatchObject({ kind: 'directedIssue', toAccountId: 'e2-af' });
  });

  it('I2: lärarnyckeln flyttas från adressfältet till fliken', () => {
    history.replaceState(null, '', '/larare?nyckel=' + 'b'.repeat(32));
    expect(teacherKey()).toBe('b'.repeat(32));
    expect(location.search).toBe('');
    expect(location.pathname).toBe('/larare');
    expect(teacherKey()).toBe('b'.repeat(32));
    expect(JSON.stringify({ ...localStorage })).not.toContain('b'.repeat(32));
    sessionStorage.clear();
    history.replaceState(null, '', '/');
  });

  it('I3: elevens plats sparas i fliken, så att en omladdning ansluter till samma spelare', () => {
    saveSeat({ server: location.origin, key: 'c'.repeat(32), playerId: 'e7' });
    expect(savedSeat(location.origin)).toEqual({ server: location.origin, key: 'c'.repeat(32), playerId: 'e7' });
    expect(savedSeat('http://annan:8788')).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain('c'.repeat(32));
    clearSeat();
    expect(savedSeat(location.origin)).toBeNull();
  });

  it('I3: läraren kan låsa rummet och ser fel från simuleringen', () => {
    const send = vi.fn();
    const info = { t: 'room' as const, code: 'ABC234', speed: 0, day: 3, dateLabel: 'År 1 · Kvartal 1 · Dag 3', status: 'pågår', started: true, locked: false, error: 'Ett fel uppstod i simuleringen och spelet pausades: x',
      players: [{ id: 'e1', name: 'Anna', color: '#000', online: true }], leaderboard: [] };
    render(<TeacherLive info={info} send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lås rummet' }));
    expect(send).toHaveBeenCalledWith({ t: 'lock', locked: true });
    expect(screen.getByRole('alert').textContent).toMatch(/spelet pausades/);
  });

  it('M12: en anslutning som servern stänger ger ett tydligt fel', () => {
    class FakeES { static CLOSED = 2; readyState = 0; onmessage: ((e: MessageEvent) => void) | null = null; onerror: (() => void) | null = null; url: string; constructor(u: string) { this.url = u; FakeES.last = this; } close() { this.readyState = 2; } static last: FakeES; }
    vi.stubGlobal('EventSource', FakeES);
    const t = serverTransport('http://localhost:8788', 'd'.repeat(32));
    const got: { t: string; message?: string }[] = [];
    t.onMessage((m) => got.push(m as { t: string; message?: string }));
    expect(FakeES.last.url).toContain('nyckel=' + 'd'.repeat(32));
    FakeES.last.readyState = 2;
    FakeES.last.onerror?.();
    expect(got.at(-1)).toMatchObject({ t: 'error' });
    expect(got.at(-1)!.message).toMatch(/Anslutningen till spelrummet bröts/);
  });
});

describe('omladdning', () => {
  it('en ström som stängs när sidan lämnas ger inget fel', () => {
    class FakeES { static CLOSED = 2; readyState = 0; onmessage: ((e: MessageEvent) => void) | null = null; onerror: (() => void) | null = null; constructor(_u: string) { FakeES.last = this; } close() { this.readyState = 2; } static last: FakeES; }
    vi.stubGlobal('EventSource', FakeES);
    const t = serverTransport('http://localhost:8788', 'e'.repeat(32));
    const got: unknown[] = [];
    t.onMessage((m) => got.push(m));
    window.dispatchEvent(new Event('beforeunload'));
    FakeES.last.readyState = 2;
    FakeES.last.onerror?.();
    expect(got).toHaveLength(0);
  });
});

describe('klassiskt tema', () => {
  it('visar Spelare i rummet med vem som är ansluten', () => {
    const w = createWorld(cfg, ALL_COMPANIES, H);
    const v = buildView(w, 0, null, 'e1', { isHost: false, online: { e1: true, e2: false } });
    render(<LeftPane view={v} onSelect={() => {}} onOpenCountry={() => {}} />);
    const list = screen.getByRole('list', { name: 'Spelare i rummet' });
    expect(list.textContent).toMatch(/Anna \(du\)/);
    expect(list.textContent).toMatch(/Bo/);
    expect(list.querySelectorAll('[data-online="false"]')).toHaveLength(1);
  });
  it('visar ingen spelarlista i enspelarläget', () => {
    const w = createWorld({ ...cfg, room: undefined }, ALL_COMPANIES);
    render(<LeftPane view={buildView(w, 0, null)} onSelect={() => {}} onOpenCountry={() => {}} />);
    expect(screen.queryByRole('list', { name: 'Spelare i rummet' })).toBeNull();
  });
});

describe('ansluta till en annan dators spelrum', () => {
  it('når servern inte stannar man kvar och får ett tydligt besked', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    const before = location.href;
    render(<Join server="" onJoined={() => {}} onBack={() => {}} />);
    fireEvent.input(screen.getByLabelText('Adress'), { target: { value: 'http://10.9.9.9:8788' } });
    fireEvent.input(screen.getByLabelText('Rumskod'), { target: { value: 'ABCDEF' } });
    fireEvent.input(screen.getByLabelText('Namn'), { target: { value: 'Anna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anslut' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Kunde inte nå/);
    expect(fetchMock).toHaveBeenCalledWith('http://10.9.9.9:8788/anslut', expect.objectContaining({ mode: 'no-cors' }));
    expect(location.href).toBe(before);
  });
});
