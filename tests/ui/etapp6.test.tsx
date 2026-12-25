// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { Market } from '../../src/ui/Market';
import { Tillsyn } from '../../src/ui/Tillsyn';
import { Larande } from '../../src/ui/Larande';
import { ReflectionDialog } from '../../src/ui/ReflectionDialog';
import { ConceptCard } from '../../src/ui/ConceptCard';
import { Overview } from '../../src/ui/modern/Overview';
import { Shell } from '../../src/ui/modern/Shell';
import { navFor } from '../../src/ui/App';
import type { GameConfig, Reflection } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 4, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Christer' };
const view = () => buildView(createWorld(cfg), 0);

describe('etapp 6 – gränssnitt', () => {
  it('filtret Påhittade bolag visar de åtta påhittade bolagen med märkning', () => {
    render(<Market companies={view().companies} onSelect={() => {}} onWatch={() => {}} />);
    fireEvent.change(screen.getByLabelText('Filter'), { target: { value: 'fiktiva' } });
    expect(screen.getAllByTestId('bolagsnamn')).toHaveLength(8);
    expect(screen.getAllByText('påhittat bolag')).toHaveLength(8);
  });

  it('stjärnan i Marknad bevakar ett bolag', () => {
    const onWatch = vi.fn();
    render(<Market companies={view().companies} onSelect={() => {}} onWatch={onWatch} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Bevaka / })[0]);
    expect(onWatch).toHaveBeenCalledWith(expect.any(String), true);
  });

  it('Tillsyn visar mätaren och sju kontakter', () => {
    render(<Tillsyn view={view()} onSelect={() => {}} />);
    expect(screen.getByRole('meter', { name: 'Tillsynsmätare' })).toBeTruthy();
    expect(screen.getByText('Inget intresse')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(8);
  });

  it('Lärande startar en utmaning', () => {
    const onAction = vi.fn();
    render(<Larande view={view()} onAction={onAction} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Starta' })[1]);
    expect(onAction).toHaveBeenCalledWith({ type: 'startChallenge', id: 'blankaren' });
    expect(screen.getByText('Första affären')).toBeTruthy();
  });

  it('reflektionsdialogen skickar svaren', () => {
    const onAction = vi.fn();
    const r: Reflection = { id: 'ref-1', chainId: 'itbubblan', title: 'IT-bubblan', startDay: 10, endDay: 300, me: 0.1, index: -0.2, trades: 4, questions: ['A?', 'B?', 'C?'], lesson: 'Lärdom.' };
    render(<ReflectionDialog reflection={r} onAction={onAction} />);
    fireEvent.input(screen.getByLabelText('A?'), { target: { value: 'svar' } });
    fireEvent.click(screen.getByText('Spara svaren'));
    expect(onAction).toHaveBeenCalledWith({ type: 'reflect', id: 'ref-1', answers: ['svar', '', ''] });
  });

  it('begreppskortet kvitteras', () => {
    const onAction = vi.fn();
    render(<ConceptCard concept={{ id: 'blankning', title: 'Blankning', text: 'Text' }} onAction={onAction} />);
    fireEvent.click(screen.getByText('Jag förstår'));
    expect(onAction).toHaveBeenCalledWith({ type: 'ackConcept', id: 'blankning' });
  });

  it('översikten visar nyckeltal, diagram, konto och affärer', () => {
    render(<Overview view={view()} onSelect={() => {}} onGo={() => {}} />);
    for (const t of ['Förmögenhet', 'NORDENINDEX', 'Kassa', 'Tillsyn', 'Förmögenhet mot index', 'Mitt konto', 'Senaste affärer']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  });

  it('skalet visar menyn och byter sida', () => {
    const onPage = vi.fn();
    const v = view();
    render(<Shell view={v} page="oversikt" nav={navFor(v)} onPage={onPage} onBack={() => {}} onForward={() => {}} canBack={false} canForward={false}
      onSpeed={() => {}} onSkip={() => {}} onSave={() => {}} onNew={() => {}} onTheme={() => {}} onSelect={() => {}} unreadNews={0} openTips={0}><p>innehåll</p></Shell>);
    expect(screen.getByRole('heading', { name: 'Översikt' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lärande' }));
    expect(onPage).toHaveBeenCalledWith('larande');
  });
});
