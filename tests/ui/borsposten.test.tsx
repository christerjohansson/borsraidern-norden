// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { LeftPane } from '../../src/ui/LeftPane';
import { CityMapView } from '../../src/ui/CityMapView';
import { buildTickerItems } from '../../src/ui/LowerThird';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';

afterEach(cleanup);
const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 40));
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
  it('visar Börsposten först och kan växla till karta', () => {
    render(<LeftPane view={view} onSelect={() => {}} />);
    expect(screen.getByText('Börsposten')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Karta' }));
    expect(screen.getByRole('img', { name: /Karta över Stockholm/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Bilder' }));
    expect(document.querySelector('.picture')).toBeTruthy();
  });
  it('klick på ett huvudkontor visar bolagsdata och adress', () => {
    const onSelect = vi.fn();
    render(<CityMapView view={view} onSelect={onSelect} />);
    const c = view.companies.find((x) => x.country === 'SE')!;
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${c.name}`) }));
    expect(screen.getByText(/huvudkontor/i)).toBeTruthy();
    fireEvent.click(screen.getByText('Öppna bolaget'));
    expect(onSelect).toHaveBeenCalledWith(c.id);
  });
});
