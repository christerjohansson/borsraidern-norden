// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { NewGame } from '../../src/ui/NewGame';
import example from '../../docs/moddar/exempel-modd.json';

afterEach(cleanup);
const file = (obj: unknown, name = 'modd.json') => new File([JSON.stringify(obj)], name, { type: 'application/json' });

describe('importera modd vid nytt spel', () => {
  it('visar förhandsgranskning och skickar modden med när spelet startar', async () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    fireEvent.change(screen.getByLabelText('Importera modd'), { target: { files: [file(example)] } });
    await waitFor(() => expect(screen.getByText(/Västkustens bolag/)).toBeTruthy());
    expect(screen.getByText(/5 bolag/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Bara moddens bolag'));
    fireEvent.click(screen.getByText('Starta spelet'));
    expect(onStart).toHaveBeenCalledTimes(1);
    const [cfg, mod] = onStart.mock.calls[0];
    expect(cfg.mod).toMatchObject({ only: true });
    expect(mod.companies).toHaveLength(5);
  });

  it('visar felen för en ogiltig modd och startar utan den', async () => {
    const onStart = vi.fn();
    render(<NewGame onStart={onStart} />);
    const bad = { ...example, companies: [{ ...example.companies[0], sector: 'rymdfart' }] };
    fireEvent.change(screen.getByLabelText('Importera modd'), { target: { files: [file(bad)] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/bransch/));
    fireEvent.click(screen.getByText('Starta spelet'));
    expect(onStart.mock.calls[0][1]).toBeUndefined();
  });

  it('en fil som inte är JSON ger ett tydligt fel', async () => {
    render(<NewGame onStart={() => {}} />);
    fireEvent.change(screen.getByLabelText('Importera modd'), { target: { files: [new File(['inte json'], 'x.json')] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/JSON/));
  });

  it('bolagsnamn med HTML visas som text', async () => {
    render(<NewGame onStart={() => {}} />);
    const m = { ...example, companies: [{ ...example.companies[0], name: '<b>Fet</b> AB' }] };
    fireEvent.change(screen.getByLabelText('Importera modd'), { target: { files: [file(m)] } });
    await waitFor(() => expect(screen.getByText('<b>Fet</b> AB', { exact: false })).toBeTruthy());
    expect(document.querySelector('.mod-preview b')).toBeNull();
  });
});
