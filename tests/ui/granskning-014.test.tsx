// @vitest-environment jsdom
// Rättelser i gränssnittet efter granskningen av 0.14.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import { createWorld, applyAction } from '../../src/engine/world';
import { buildView, companyDetail } from '../../src/worker/protocol';
import { MittBolag } from '../../src/ui/MittBolag';
import { CeoPanel } from '../../src/ui/CeoPanel';
import { CompanyView } from '../../src/ui/CompanyView';
import { ownCompaniesOf } from '../../src/engine/ownCompanies';
import type { GameConfig, World } from '../../src/engine/types';

afterEach(cleanup);
const cfg: GameConfig = { mode: 'sandlåda', seed: 59, startCapitalSEK: 3e9, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
function withOwn(kind: 'invest' | 'operativ'): World {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: 2e8 }).world;
  return applyAction(w, { type: 'formCompany', kind, name: 'Eget AB', sector: 'verkstad', capitalSEK: 5e7 }).world;
}

describe('granskningen av 0.14 i gränssnittet', () => {
  it('ett investmentbolag visar inga vd-kandidater', () => {
    render(<MittBolag view={buildView(withOwn('invest'), 0)} onAction={() => {}} onGo={() => {}} />);
    expect(screen.queryByText('Anställ')).toBeNull();
    expect(screen.getByText(/förvaltas av holdingbolaget/)).toBeTruthy();
  });

  it('stjärnorna och skärmläsarens text visar samma skicklighet', () => {
    const { container } = render(<MittBolag view={buildView(withOwn('operativ'), 0)} onAction={() => {}} onGo={() => {}} />);
    for (const td of container.querySelectorAll('td[aria-label^="Skicklighet"]')) {
      const n = Number(td.getAttribute('aria-label')!.match(/(\d) av 5/)![1]);
      expect((td.textContent!.match(/★/g) ?? []).length).toBe(n);
    }
  });

  it('ett eget bolag noteras under Mitt bolag, inte i styrelserummet', () => {
    const w = withOwn('operativ');
    const v = buildView(w, 0);
    const b = v.boardroom.find((x) => x.companyId === ownCompaniesOf(w, 'p')[0].id)!;
    render(<CeoPanel b={b} view={v} op={() => {}} onAction={() => {}} />);
    expect(screen.queryByText('Notera bolaget igen')).toBeNull();
    expect(screen.getByText(/noteras under Mitt bolag/)).toBeTruthy();
  });

  it('värderingsverktyget visas inte för banker, försäkringsbolag och investmentbolag', () => {
    const w = createWorld(cfg);
    const v = buildView(w, 0);
    for (const sector of ['bank', 'forsakring', 'investmentbolag']) {
      const row = v.companies.find((c) => c.sector === sector && c.status === 'listed')!;
      render(<CompanyView row={row} detail={companyDetail(w, row.id)} view={v} onAction={() => {}} />);
      expect(screen.queryByRole('region', { name: 'Värdera bolaget' })).toBeNull();
      cleanup();
    }
  });

  it('i sparläget har bolagssidan inga uppköpsbud eller smutsiga knep', () => {
    const w = createWorld({ ...cfg, startCapitalSEK: 10_000, saver: { monthlySEK: 1000, fund: 'FND:fnd-norden' } });
    const v = buildView(w, 0);
    const row = v.companies.find((c) => c.status === 'listed')!;
    const { container } = render(<CompanyView row={row} detail={null} view={v} onAction={() => {}} />);
    expect(container.querySelector('.bid')).toBeNull();
    expect(screen.queryByText(/Smutsiga knep/)).toBeNull();
    expect(screen.getByText('Handla')).toBeTruthy();
  });
});
