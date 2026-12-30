// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup, act } from '@testing-library/preact';
import { LeftPane } from '../../src/ui/LeftPane';
import { buildTickerItems } from '../../src/ui/LowerThird';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';

afterEach(cleanup);
const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, [...ALL_COMPANIES.slice(0, 30), ...ALL_COMPANIES.filter((c) => c.country !== 'SE').slice(0, 10)]);
const view = buildView({ ...w, news: [{ day: 0, title: 'Riksbanken höjer styrräntan', body: 'Räntan höjs.', tone: 'negativ' }] }, 0);

describe('nyhetsremsa och kurstavla', () => {
  it('innehåller nyheter, index och bolagskurser', () => {
    const t = buildTickerItems(view);
    expect(t.news).toContain('Riksbanken höjer styrräntan');
    expect(t.data[0].label).toBe('NORDENINDEX');
    expect(t.data.some((d) => d.label === view.companies[0].ticker)).toBe(true);
    expect(t.data.some((d) => d.label === 'EUR/SEK')).toBe(true);
  });
});

describe('vänstervyn', () => {
  it('visar Börsposten först och kan växla till Nordenkartan', () => {
    render(<LeftPane view={view} onSelect={() => {}} onOpenCountry={() => {}} />);
    expect(screen.getByText('Börsposten')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Karta' }));
    expect(screen.getByRole('img', { name: /Karta över Norden/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Bilder' }));
    expect(document.querySelector('.picture')).toBeTruthy();
  });
  it('klick på Stockholm på kartan öppnar den svenska börsen', () => {
    const onOpen = vi.fn();
    render(<LeftPane view={view} onSelect={() => {}} onOpenCountry={onOpen} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Karta' }));
    fireEvent.click(screen.getByRole('button', { name: /^Öppna Nasdaq Stockholm, Stockholm/ }));
    expect(onOpen).toHaveBeenCalledWith('SE');
  });
});

import { LowerThird } from '../../src/ui/LowerThird';
import { buildFrontPage } from '../../src/media/frontpage';

describe('granskningsfynd Börsposten', () => {
  it('citatet byts inte varje börsdag', () => {
    const quotes = new Set(Array.from({ length: 21 }, (_, i) => buildFrontPage({ ...view, day: 105 + i }).quote));
    expect(quotes.size).toBe(1);
  });
  it('nya rubriker skjuter inte undan remsan medan den rullar, men kurserna uppdateras', () => {
    const { rerender, container } = render(<LowerThird view={view} />);
    const top = view.companies.filter((c) => c.status === 'listed').sort((a, b) => b.marketCapSEK - a.marketCapSEK)[0];
    const v2 = { ...view, news: [{ day: 1, title: 'Helt ny rubrik', body: '', tone: 'neutral' as const }, ...view.news], companies: view.companies.map((c) => (c.id === top.id ? { ...c, price: 123.45 } : c)) };
    rerender(<LowerThird view={v2} />);
    expect(container.querySelector('.lt-news')!.textContent).not.toContain('Helt ny rubrik');
    expect(container.querySelector('.lt-data')!.textContent).toContain('123,45');
  });
  it('vyn byter inte läge när användaren har fokus i den', () => {
    vi.useFakeTimers();
    try {
      render(<LeftPane view={view} onSelect={() => {}} onOpenCountry={() => {}} />);
      const tab = screen.getByRole('tab', { name: 'Tidning' });
      tab.focus();
      fireEvent.focusIn(tab);
      act(() => { vi.advanceTimersByTime(16000); });
      expect(screen.getByRole('tab', { name: 'Tidning' }).getAttribute('aria-selected')).toBe('true');
      tab.blur(); fireEvent.focusOut(tab);
      act(() => { vi.advanceTimersByTime(61000); });
      expect(screen.getByRole('tab', { name: 'Tidning' }).getAttribute('aria-selected')).toBe('false');
    } finally { vi.useRealTimers(); }
  });
});

import { Boardroom } from '../../src/ui/Boardroom';
describe('rättningar etapp 4 (gränssnitt)', () => {
  it('NORDENINDEX i kurstavlan använder motorns dagsförändring och nivå', () => {
    const t = buildTickerItems(view);
    expect(t.data[0].change).toBe(view.indexChange1d);
    expect(t.data[0].value).toBe(view.indexLevel.toFixed(1).replace('.', ','));
  });
  it('styrelserummets reglage följer nya värden efter autopilot', () => {
    const c = w.companies[0];
    const owned = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: 'p' } : x)), accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: c.shareClasses.map((s) => ({ companyId: c.id, cls: s.cls, qty: Math.ceil(s.shares * 0.6), avgCost: 1 })) } : a)) };
    const v1 = buildView({ ...owned, companies: owned.companies.map((x) => (x.id === c.id ? { ...x, policy: { ...x.policy, payoutRatio: 0.5 } } : x)) }, 0);
    const v2 = buildView({ ...owned, companies: owned.companies.map((x) => (x.id === c.id ? { ...x, policy: { ...x.policy, payoutRatio: 0.2 } } : x)) }, 0);
    const { rerender } = render(<Boardroom view={v1} onAction={() => {}} />);
    expect((screen.getByLabelText('Utdelningsandel (% av vinsten)') as HTMLInputElement).value).toBe('50');
    rerender(<Boardroom view={v2} onAction={() => {}} />);
    expect((screen.getByLabelText('Utdelningsandel (% av vinsten)') as HTMLInputElement).value).toBe('20');
  });
});
