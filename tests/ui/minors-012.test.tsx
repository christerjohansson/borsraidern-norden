// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import { NordicMap, nordicMarkets } from '../../src/ui/NordicMap';
import { LeftPane } from '../../src/ui/LeftPane';
import { Overview } from '../../src/ui/modern/Overview';
import { ILLUSTRATIONS } from '../../src/media/illustrations';
import { createWorld } from '../../src/engine/world';
import { buildView } from '../../src/worker/protocol';
import { ALL_COMPANIES } from '../../src/data/companies';
import { webbBolag } from '../../src/edition';
import type { GameConfig } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' };

describe('Nordenkartan', () => {
  it('skärmläsare får siffrorna för varje börs', () => {
    const v = buildView(createWorld(cfg), 0);
    render(<NordicMap companies={v.companies} onOpenCountry={() => {}} />);
    const b = screen.getByRole('button', { name: /Nasdaq Stockholm/ });
    expect(b.getAttribute('aria-label')).toMatch(/noterade bolag/);
    expect(b.getAttribute('aria-label')).toMatch(/börsvärde/);
    expect(screen.getAllByText(/noterade/).length).toBeGreaterThan(0);
  });
  it('räknar inte bolag i konkurs', () => {
    const v = buildView(createWorld(cfg), 0);
    const se = v.companies.filter((c) => c.country === 'SE' && c.status === 'listed').length;
    const bankrupt = v.companies.map((c, i) => (c.country === 'SE' && i % 2 === 0 ? { ...c, status: 'bankrupt' as const } : c));
    expect(nordicMarkets(bankrupt).SE.count).toBeLessThan(se);
    expect(nordicMarkets(bankrupt).SE.count).toBe(bankrupt.filter((c) => c.country === 'SE' && c.status === 'listed').length);
  });
});

describe('Börsposten', () => {
  it('bildtexten för staden handlar inte längre om huvudkontor', () => {
    expect(ILLUSTRATIONS.find((x) => x.id === 'stad')!.caption).not.toMatch(/Huvudkontor/);
  });
});

describe('med bara svenska bolag', () => {
  const v = buildView(createWorld(cfg, webbBolag(ALL_COMPANIES)), 0);
  it('heter indexets nyckeltal Stockholmsbörsen', () => {
    render(<Overview view={v} onSelect={() => {}} onGo={() => {}} />);
    expect(screen.getByText('Stockholmsbörsen')).toBeTruthy();
    expect(screen.queryByText('Nordens börser')).toBeNull();
  });
  it('har vänsterpanelen inget kartläge', () => {
    render(<LeftPane view={v} onSelect={() => {}} onOpenCountry={() => {}} />);
    expect(screen.queryByRole('tab', { name: 'Karta' })).toBeNull();
  });
});
