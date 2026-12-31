// @vitest-environment jsdom
// Hela appen mot den riktiga motorn: fel på startsidan, överlämning efter laddning och olästa nyheter per spelare.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { handleMessage, initialState, type EngineState, type ToWorker } from '../../src/worker/protocol';

const bus: { cb?: (e: { data: unknown }) => void } = {};
let state: EngineState = initialState();
class FakeWorker { set onmessage(f: (e: { data: unknown }) => void) { bus.cb = f; } postMessage(m: ToWorker) { const r = handleMessage(state, m); state = r.state; for (const o of r.out) bus.cb?.({ data: JSON.parse(JSON.stringify(o)) }); } }
vi.stubGlobal('Worker', FakeWorker);
const { App } = await import('../../src/ui/App');
afterEach(() => { cleanup(); state = initialState(); });
const click = (t: string | RegExp) => act(async () => { fireEvent.click(screen.getByText(t)); });
const importMod = async (json: unknown) => {
  const input = screen.getByLabelText('Importera modd') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [new File([JSON.stringify(json)], 'm.json')], configurable: true });
  await act(async () => { fireEvent.change(input); await new Promise((r) => setTimeout(r, 50)); });
};
const mod = JSON.parse(readFileSync('docs/moddar/exempel-scenario.json', 'utf8'));

describe('appen från startsidan', () => {
  it('exempelscenariot startar från filen', async () => {
    render(<App />);
    await importMod(mod);
    await click('Spela scenariot');
    expect(screen.getByText(/Mål: Ta kontroll över Orust Varv/)).toBeTruthy();
  }, 60_000);
  it('ett fel från motorn syns på startsidan', async () => {
    render(<App />);
    const { ALL_COMPANIES } = await import('../../src/data/companies');
    await importMod({ ...mod, scenario: { ...mod.scenario, goal: { kind: 'kontroll', companyId: ALL_COMPANIES[0].id } } });
    fireEvent.click(screen.getByLabelText('Bara moddens bolag'));
    await click('Spela scenariot');
    expect(screen.getByRole('alert').textContent).toMatch(/inte finns i spelet/);
  }, 60_000);
  it('överlämningen kommer före varje spelare, och slutet visas direkt', async () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('Flera vid samma dator'));
    fireEvent.input(screen.getByLabelText('Namn på spelare 1'), { target: { value: 'Ada' } });
    fireEvent.input(screen.getByLabelText('Namn på spelare 2'), { target: { value: 'Bo' } });
    fireEvent.change(screen.getByLabelText('En runda är'), { target: { value: '63' } });
    await click('Starta spelet');
    expect(screen.getByText('Adas tur')).toBeTruthy();
    expect(screen.queryByText('Portfölj')).toBeNull();
    await click('Jag är Ada, börja');
    await click('Klar – nästa är Bo');
    expect(screen.getByText('Bos tur')).toBeTruthy();
    // Motorn avgör när spelet är slut; hoppa fram genom rundorna.
    for (let i = 0; i < 40 && state.world!.status === 'pågår'; i++) {
      state = { ...state, world: { ...state.world!, dilemmas: [] } };
      const ready = screen.queryByText(/^Jag är/);
      if (ready) await click(/^Jag är/);
      state = { ...state, world: { ...state.world!, dilemmas: [] } };
      await click(/^Klar/);
    }
    expect(state.world!.status).toBe('mål_uppnått');
    expect(screen.queryByText(/ tur$/)).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Spelet är slut' })).toBeTruthy();
  }, 120_000);
});
