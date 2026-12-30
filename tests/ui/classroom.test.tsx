// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { NewGame } from '../../src/ui/NewGame';
import { Teacher, toCsv } from '../../src/ui/Teacher';
import { ClassroomEnd } from '../../src/ui/ClassroomEnd';
import { encodeCode, decodeCode } from '../../src/classroom/code';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import type { VerifyResult } from '../../src/classroom/result';

afterEach(cleanup);
const code = encodeCode({ seed: 4242, capital: 1e8, ai: 2, aiDifficulty: 'svår', playerDifficulty: 'normal', years: 2, events: 2 });
const res = (player: string, status: VerifyResult['status'], wealthSEK: number): VerifyResult => ({ status, player, wealthSEK, vsIndex: 0.123, karma: -5, heatStage: 1, trades: 12, grade: 50 });

describe('klassrum i gränssnittet', () => {
  it('gå med med en giltig startkod startar ett klassrumsspel', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    fireEvent.input(screen.getByPlaceholderText('Du'), { target: { value: 'Alva' } });
    fireEvent.input(screen.getByLabelText('Startkod'), { target: { value: code.toLowerCase() } });
    fireEvent.click(screen.getByText('Gå med'));
    const cfg = onStart.mock.calls[0][0];
    expect(cfg).toMatchObject({ seed: 4242, aiCount: 2, aiDifficulty: 'svår', eventFrequency: 2, playerName: 'Alva', classroom: { code, years: 2 } });
  });

  it('en ogiltig kod ger ett felmeddelande', () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    fireEvent.input(screen.getByLabelText('Startkod'), { target: { value: 'MS1-AAAA-AAAA-AAAB' } });
    fireEvent.click(screen.getByText('Gå med'));
    expect(onStart).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/kontrollsiffra/);
  });

  it('lärarvyn skapar en startkod', () => {
    render(<Teacher verify={async () => res('x', 'verifierad', 1)} onBack={() => {}} />);
    fireEvent.change(screen.getByLabelText('Längd'), { target: { value: '3' } });
    fireEvent.click(screen.getByText('Skapa startkod'));
    const shown = screen.getByTestId('startkod').textContent!;
    expect(decodeCode(shown)).toMatchObject({ years: 3 });
  });

  it('lärarvyn läser in två filer och visar verifierad och avviker', async () => {
    const verify = vi.fn(async (f: unknown, _code?: string) => ((f as { player: string }).player === 'Alva' ? res('Alva', 'verifierad', 2e8) : res('Bo', 'avviker', 3e8)));
    render(<Teacher verify={verify} onBack={() => {}} />);
    fireEvent.input(screen.getByLabelText('Startkod att jämföra med'), { target: { value: code } });
    const files = [new File([JSON.stringify({ player: 'Alva' })], 'alva.json'), new File([JSON.stringify({ player: 'Bo' })], 'bo.json')];
    fireEvent.change(screen.getByLabelText('Läs in resultatfiler'), { target: { files } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
    expect(verify).toHaveBeenCalledTimes(2);
    expect(verify.mock.calls[0][1]).toBe(code);
    const rows = screen.getAllByRole('row').map((r) => r.textContent);
    expect(rows[1]).toMatch(/Alva.*verifierad/);
    expect(rows[2]).toMatch(/Bo.*avviker/);
  });

  it('CSV har rubrikrad, semikolon och decimalkomma', () => {
    const csv = toCsv([res('Alva', 'verifierad', 123456789.4), res('Bo; "Bus"', 'avviker', 1)]);
    const lines = csv.replace('\ufeff', '').trim().split('\r\n');
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(lines[0]).toBe('Plats;Namn;Förmögenhet (kr);Mot index (procentenheter);Karma;Tillsyn;Affärer;Processbetyg;Status');
    expect(lines[1]).toBe('1;Alva;123456789;12,3;-5;1;12;50;verifierad');
    expect(lines[2]).toBe('2;"Bo; ""Bus""";1;12,3;-5;1;12;50;avviker');
  });

  it('slutdialogen visas när klassrumsspelet är slut', () => {
    const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Alva', classroom: { code, years: 2 } });
    const onDownload = vi.fn();
    render(<ClassroomEnd view={{ ...buildView(w, 0), status: 'slut' }} onDownload={onDownload} />);
    expect(screen.getByRole('dialog', { name: 'Klassrumsspelet är slut' })).toBeTruthy();
    fireEvent.click(screen.getByText('Ladda ner resultat'));
    expect(onDownload).toHaveBeenCalled();
  });
});
