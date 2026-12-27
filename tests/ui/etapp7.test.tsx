// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import { buildView, companyDetail } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { Riksbank } from '../../src/ui/Riksbank';
import { SwapPanel } from '../../src/ui/SwapPanel';
import { StrategyBuilder } from '../../src/ui/StrategyBuilder';
import { PropertyPanel } from '../../src/ui/PropertyPanel';
import { DirtyTricks } from '../../src/ui/DirtyTricks';
import { ReportCalendar } from '../../src/ui/ReportCalendar';
import { Rantor } from '../../src/ui/Rantor';
import { optionUnderlyings } from '../../src/engine/instruments/options';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 4, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Christer' };
const w = createWorld(cfg);
const view = buildView(w, 0);

describe('etapp 7 – gränssnitt', () => {
  it('Riksbankskortet visar styrräntan, nästa beslut och räntebanan', () => {
    render(<Riksbank view={view} />);
    expect(screen.getByRole('region', { name: 'Riksbanken' })).toBeTruthy();
    expect(screen.getByText(/Nästa räntebesked/)).toBeTruthy();
    expect(screen.getByText(/→/)).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(6);
  });

  it('swappanelen skickar en swap där spelaren betalar fast', () => {
    const onAction = vi.fn();
    render(<SwapPanel view={view} onAction={onAction} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Betala fast' })[1]);
    expect(onAction).toHaveBeenCalledWith({ type: 'deriv', accountId: 'p-af', key: view.rates.swaps.find((s) => s.country === 'SE' && s.years === 5)!.key, qty: 10 });
  });

  it('strategibyggaren ritar diagrammet och lägger strategin i en affär', () => {
    const u = optionUnderlyings(w).find((x) => x !== 'IDX')!;
    const v = buildView(w, 0, u);
    const chain = v.instruments.chain!;
    const onAction = vi.fn();
    render(<StrategyBuilder chain={chain} expiryDay={chain.expiries[0].day} accountId="p-af" qty={2} onAction={onAction} />);
    expect(screen.getByRole('img', { name: 'Vinst och förlust vid förfall' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Strategi'), { target: { value: 'butterfly' } });
    expect(screen.getByText(/sälj 4 köpoption/)).toBeTruthy();
    fireEvent.click(screen.getByText('Lägg strategin'));
    expect(onAction).toHaveBeenCalledWith({ type: 'strategy', accountId: 'p-af', underlying: u, kind: 'butterfly', expiryDay: chain.expiries[0].day, qty: 2 });
  });

  it('fastighetspanelen visar belåningsgrad och varnar för brutna lånevillkor', () => {
    const c = w.companies.find((x) => x.property)!;
    const d = companyDetail(w, c.id)!;
    const { unmount } = render(<PropertyPanel p={d.property!} currency={c.currency} />);
    expect(screen.getByText('Belåningsgrad')).toBeTruthy();
    expect(screen.queryByText(/Lånevillkoren är brutna/)).toBeNull();
    expect(screen.getByRole('list', { name: 'Förfallostege' }).children.length).toBeGreaterThan(0);
    unmount();
    render(<PropertyPanel p={{ ...d.property!, breach: true, ltv: 0.7 }} currency={c.currency} />);
    expect(screen.getByText(/Lånevillkoren är brutna/)).toBeTruthy();
  });

  it('smutsiga knep visar varning och skickar action dirty', () => {
    const row = view.companies.find((c) => c.status === 'listed')!;
    const onAction = vi.fn();
    render(<DirtyTricks row={row} onAction={onAction} />);
    expect(screen.getByText('Knepen är olagliga eller oetiska. Finansinspektionen och domstolen kan fälla dig.')).toBeTruthy();
    fireEvent.click(screen.getByText('Sprid ryktet'));
    expect(onAction).toHaveBeenCalledWith({ type: 'dirty', kind: 'rykte', companyId: row.id, dir: -1 });
    fireEvent.click(screen.getByText('Stäm bolaget'));
    expect(onAction).toHaveBeenLastCalledWith({ type: 'dirty', kind: 'stamning', companyId: row.id });
  });

  it('rapportkalendern visar tomt läge och rader', () => {
    const { unmount } = render(<ReportCalendar rows={[]} day={0} />);
    expect(screen.getByText('Inga rapporter de närmaste 15 dagarna.')).toBeTruthy();
    unmount();
    const onSelect = vi.fn();
    render(<ReportCalendar rows={[{ companyId: 'x', name: 'Exempel AB', ticker: 'EX', day: 5, consensus: 2e8, currency: 'SEK', mine: true }]} day={4} onSelect={onSelect} />);
    expect(screen.getByText('I morgon')).toBeTruthy();
    fireEvent.click(screen.getByText('Exempel AB'));
    expect(onSelect).toHaveBeenCalledWith('x');
  });

  it('Räntor visar konverteringsknapp för konvertibler', () => {
    const bond = view.instruments.bonds[0];
    const v = { ...view, instruments: { ...view.instruments, bonds: view.instruments.bonds.map((b) => (b.id === bond.id ? { ...b, convertible: true } : b)), myDerivs: [{ accountId: 'p-af', accountLabel: 'AF', key: bond.key, kind: 'bond', label: 'Lån', qty: 5, avgCost: 1000, valueSEK: 5000, pnlSEK: 0 }] } };
    const onAction = vi.fn();
    render(<Rantor view={v} onAction={onAction} />);
    fireEvent.click(screen.getByText('Konvertera'));
    expect(onAction).toHaveBeenCalledWith({ type: 'convert', accountId: 'p-af', bondId: bond.id, qty: 5 });
  });
});
