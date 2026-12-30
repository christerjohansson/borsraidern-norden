// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { Teacher, toCsv } from '../../src/ui/Teacher';
import { encodeCode } from '../../src/classroom/code';
import type { VerifyResult } from '../../src/classroom/result';

afterEach(cleanup);
const code = encodeCode({ seed: 11, capital: 1e8, ai: 1, aiDifficulty: 'normal', playerDifficulty: 'normal', years: 1, events: 1 });
const ok = (player: string): VerifyResult => ({ status: 'verifierad', player, wealthSEK: 1, vsIndex: 0, karma: -3, heatStage: 0, trades: 1, grade: 50 });

describe('lärarvyn efter granskningen', () => {
  it('I4: resultatfiler kan inte läsas in utan en giltig startkod att jämföra med', () => {
    render(<Teacher verify={async () => ok('x')} onBack={() => {}} />);
    expect((screen.getByLabelText('Läs in resultatfiler') as HTMLInputElement).disabled).toBe(true);
    fireEvent.input(screen.getByLabelText('Startkod att jämföra med'), { target: { value: code } });
    expect((screen.getByLabelText('Läs in resultatfiler') as HTMLInputElement).disabled).toBe(false);
  });

  it('I5: namn som börjar med =, +, - eller @ blir text i CSV, men negativ karma är kvar som tal', () => {
    const csv = toCsv([ok('=HYPERLINK("x")'), ok('+1'), ok('@SUM(A1)'), ok('-2')]);
    const lines = csv.replace('\ufeff', '').trim().split('\r\n');
    expect(lines[1].split(';')[1]).toBe(`"'=HYPERLINK(""x"")"`);
    expect(lines[2].split(';')[1]).toBe("'+1");
    expect(lines[3].split(';')[1]).toBe("'@SUM(A1)");
    expect(lines[4].split(';')[1]).toBe("'-2");
    expect(lines[1].split(';')[4]).toBe('-3');
  });

  it('M3: ett fel vid verifieringen lämnar inte vyn hängande', async () => {
    render(<Teacher verify={async () => { throw new Error('motorn föll'); }} onBack={() => {}} />);
    fireEvent.input(screen.getByLabelText('Startkod att jämföra med'), { target: { value: code } });
    fireEvent.change(screen.getByLabelText('Läs in resultatfiler'), { target: { files: [new File(['{"player":"A"}'], 'a.json')] } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getAllByRole('row')[1].textContent).toMatch(/ogiltig/);
  });
});
