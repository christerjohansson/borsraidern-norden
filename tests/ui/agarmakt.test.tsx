// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/preact';
import { createWorld, HUMAN_ID } from '../../src/engine/world';
import { agmDay } from '../../src/engine/agm';
import { agmView, ownershipView } from '../../src/worker/agarmaktView';
import { buildView } from '../../src/worker/protocol';
import { Stamma } from '../../src/ui/Stamma';
import { Agarkarta } from '../../src/ui/Agarkarta';
import { navFor } from '../../src/ui/App';
import type { CompanyState, GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 7, startCapitalSEK: 1e11, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'Test' };
const stake = (c: CompanyState, share: number) => c.shareClasses.map((sc) => ({ companyId: c.id, cls: sc.cls, qty: Math.floor(sc.shares * share), avgCost: 1 }));

function setup(share: number) {
  const w0 = createWorld(cfg);
  const c = w0.companies.find((x) => x.status === 'listed' && !x.fictional && !x.controllerId)!;
  const t = w0.companies.find((x) => x.status === 'listed' && x.id !== c.id && !x.fictional)!;
  const w: World = {
    ...w0, day: agmDay(c) - 5,
    accounts: [...w0.accounts.map((a) => (a.id === 'p-af' ? { ...a, positions: stake(c, share) } : a)),
      { id: 'inv-c', ownerId: `company:${c.id}`, type: 'BOLAG', name: c.name, cashSEK: 1e8, loanSEK: 0, positions: stake(t, 0.08), derivs: [], realizedGainsYTD: 0, dividendsYTD: 0, iskCapitalSamples: [], taxableYTD: 0 }],
    companies: w0.companies.map((x) => (x.id === c.id ? { ...x, investAccountId: 'inv-c', sector: 'investmentbolag' as const } : x)),
  };
  return { w, c, t };
}

describe('vyn för årsstämmor', () => {
  it('visar kommande stämmor där spelaren har minst 1 %', () => {
    const { w, c } = setup(0.25);
    const rows = agmView(w, HUMAN_ID);
    const r = rows.find((x) => x.companyId === c.id)!;
    expect(r.daysLeft).toBe(5);
    expect(r.canNominate).toBe(true);
    expect(r.myVotes).toBeCloseTo(0.25, 2);
  });
  it('inga stämmor utan aktier', () => {
    const { w } = setup(0);
    expect(agmView(w, HUMAN_ID)).toEqual([]);
  });
});

describe('ägarkartan', () => {
  it('visar ägare, innehav och substansrabatt', () => {
    const { w, c, t } = setup(0.12);
    const v = ownershipView(w);
    const row = v.rows.find((x) => x.companyId === c.id)!;
    expect(row.owners.find((o) => o.owner === HUMAN_ID)!.votes).toBeCloseTo(0.12, 2);
    expect(row.holdings[0].companyId).toBe(t.id);
    expect(row.substansSEK).toBeGreaterThan(0);
    expect(typeof row.discount).toBe('number');
  });
  it('räknar inte substansrabatt för ett rörelsebolag med små innehav', () => {
    const { w, c } = setup(0.12);
    const op: World = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, sector: 'verkstad' as const } : x)) };
    const row = ownershipView(op).rows.find((x) => x.companyId === c.id)!;
    expect(row.discount).toBeUndefined();
  });
  it('visar ägarsfärer för den som styr bolag', () => {
    const { w, c } = setup(0.12);
    const s: World = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, controllerId: HUMAN_ID } : x)) };
    expect(ownershipView(s).spheres.find((x) => x.owner === HUMAN_ID)!.companies[0].companyId).toBe(c.id);
  });
});

describe('gränssnittet', () => {
  it('Stämma skickar kandidatur och röst', () => {
    const { w, c } = setup(0.12);
    const s: World = { ...w, agm: { nominations: [], votes: [], motions: [{ companyId: c.id, by: w.players.find((p) => p.ai)!.id, perShare: 2 }] } };
    const onAction = vi.fn();
    render(<Stamma view={buildView(s, 0)} onAction={onAction} />);
    fireEvent.click(screen.getByRole('button', { name: /Kandidera som ordförande/ }));
    expect(onAction).toHaveBeenCalledWith({ type: 'agmNominate', companyId: c.id, on: true });
    fireEvent.click(screen.getByRole('button', { name: /Rösta ja/ }));
    expect(onAction).toHaveBeenCalledWith({ type: 'agmVote', companyId: c.id, motion: 'extraUtdelning', yes: true });
  });
  it('Ägarkartan visar kontrollkedjan och substansrabatten för valt bolag', () => {
    const { w, c } = setup(0.12);
    render(<Agarkarta view={buildView(w, 0)} onSelect={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: c.name }));
    expect(screen.getByText(/Substansrabatt|Substanspremie/)).toBeTruthy();
  });
  it('menyn har Ägarkarta', () => {
    const { w } = setup(0.12);
    expect(navFor(buildView(w, 0)).some((i) => i.id === 'agarkarta')).toBe(true);
  });
});
