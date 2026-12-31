// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import { createWorld, stepDay } from '../../src/engine/world';
import { stepElections, nextElection, ELECTION_COUNTRIES } from '../../src/engine/elections';
import { buildView } from '../../src/worker/protocol';
import { NordicMap, moveFill } from '../../src/ui/NordicMap';
import LANDER from '../../src/media/norden-lander.json';
import type { GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 12, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'T' };

describe('levande Nordenkarta', () => {
  it('alla länder har en form inom kartan', () => {
    for (const d of Object.values(LANDER)) {
      const xs = d.match(/\d+/g)!.map(Number);
      expect(d.startsWith('M')).toBe(true);
      expect(Math.max(...xs)).toBeLessThanOrEqual(1600);
    }
    expect(Object.keys(LANDER).sort()).toEqual(['DK', 'FI', 'IS', 'NO', 'SE']);
  });
  it('färgen följer rörelsen och har ett tak', () => {
    expect(moveFill(0.01).fill).not.toBe(moveFill(-0.01).fill);
    expect(moveFill(0.5).opacity).toBe(moveFill(0.02).opacity);
    expect(moveFill(NaN).fill).toBe(moveFill(0).fill);
  });
  it('val hålls vart fjärde år, syns i förväg och ger en nyhet', () => {
    for (const c of ELECTION_COUNTRIES) expect(nextElection(c, nextElection(c, 0) + 1) - nextElection(c, 0)).toBe(1008);
    const w0 = createWorld(cfg), d = nextElection('FI', 0);
    expect(buildView({ ...w0, day: d - 5 }, 0).mapEvents).toContainEqual(expect.objectContaining({ kind: 'val', country: 'FI', title: 'Val om 5 börsdagar' }));
    const w = stepElections({ ...w0, day: d });
    expect(w.news.at(-1)).toMatchObject({ event: 'val-FI', day: d });
    expect(stepElections({ ...w0, day: d })).toEqual(w);
    expect(stepElections({ ...w0, day: d, config: { ...cfg, eventFrequency: 0 } }).news).toHaveLength(1);
    expect(buildView(w, 0).mapEvents.filter((e) => e.country === 'FI')).toHaveLength(1);
  });
  it('händelser visas i femton dagar', () => {
    const w0: World = { ...createWorld(cfg), day: 30 };
    const w = { ...w0, news: [{ day: 20, title: 'Stormen orsakar stora skador', body: '', tone: 'negativ' as const, event: 'forsakring-storm' }] };
    expect(buildView(w, 0).mapEvents).toEqual([{ kind: 'storm', title: 'Stormen orsakar stora skador', day: 20 }]);
    expect(buildView({ ...w, day: 36 }, 0).mapEvents).toEqual([]);
  });
  it('kartan ritar bara länder med bolag och beskriver händelserna i text', () => {
    const v = buildView(stepDay(createWorld(cfg)), 0);
    const { container } = render(<NordicMap companies={v.companies.filter((c) => c.country === 'SE')} onOpenCountry={() => {}} events={[{ kind: 'storm', title: 'Stormen drar in', day: 1 }]} />);
    expect([...container.querySelectorAll('.nmap-land path')].map((p) => p.getAttribute('data-country'))).toEqual(['SE']);
    expect(screen.getByRole('list', { name: 'Händelser på kartan' }).textContent).toContain('Stormen drar in');
  });
});
