// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import { TeacherLive, liveCsv } from '../../src/ui/TeacherLive';
import { toCsv } from '../../src/ui/Teacher';
import type { RoomInfo } from '../../src/worker/client';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const info: RoomInfo = {
  t: 'room', code: 'ABC234', speed: 5, day: 40, dateLabel: 'År 1 · Kvartal 1 · Dag 40', status: 'pågår', started: true,
  players: [{ id: 'e1', name: 'Anna', color: '#f6ad55', online: true }, { id: 'e2', name: 'Bo', color: '#63b3ed', online: false }],
  leaderboard: [
    { id: 'e2', name: 'Bo', wealthSEK: 120e6, vsIndex: 0.05, karma: 3, heatStage: 0, trades: 4, online: false, grade: 50 },
    { id: 'e1', name: 'Anna', wealthSEK: 101e6, vsIndex: -0.01, karma: -12, heatStage: 1, trades: 9, online: true, grade: 50 },
  ],
};

describe('lärarens livevy', () => {
  it('topplistan sorteras på förmögenhet och visar tillsyn och karma', () => {
    render(<TeacherLive info={info} send={() => {}} />);
    const rows = screen.getAllByRole('row');
    expect(rows[1].textContent).toMatch(/Bo/);
    expect(rows[2].textContent).toMatch(/Anna/);
    expect(rows[2].textContent).toMatch(/-12/);
    expect(screen.getByText('ABC234')).toBeTruthy();
  });

  it('ta bort spelare skickar kick, och paus och hastighet skickas till servern', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const send = vi.fn();
    render(<TeacherLive info={info} send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ta bort Anna' }));
    expect(send).toHaveBeenCalledWith({ t: 'kick', playerId: 'e1' });
    fireEvent.click(screen.getByRole('button', { name: 'Paus' }));
    expect(send).toHaveBeenCalledWith({ t: 'speed', daysPerMinute: 0 });
    fireEvent.click(screen.getByRole('button', { name: '20×' }));
    expect(send).toHaveBeenCalledWith({ t: 'speed', daysPerMinute: 20 });
  });

  it('CSV som i Task 5', () => {
    const csv = liveCsv(info.leaderboard as never);
    const ref = toCsv([{ status: 'frånkopplad', player: 'Bo', wealthSEK: 120e6, vsIndex: 0.05, karma: 3, heatStage: 0, trades: 4, grade: 50 }, { status: 'ansluten', player: 'Anna', wealthSEK: 101e6, vsIndex: -0.01, karma: -12, heatStage: 1, trades: 9, grade: 50 }]);
    expect(csv).toBe(ref);
    expect(csv.startsWith('\ufeffPlats;Namn;Förmögenhet (kr)')).toBe(true);
  });

  it('innan start visas ett formulär som startar spelet med alla anslutna', () => {
    const send = vi.fn();
    render(<TeacherLive info={{ ...info, started: false, leaderboard: [] }} send={send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Starta spelet' }));
    expect(send.mock.calls[0][0]).toMatchObject({ t: 'new', cfg: { startCapitalSEK: 1e8 } });
  });
});
