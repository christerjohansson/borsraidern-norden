import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ownCompaniesOf, LIST_MIN_EQUITY_SEK } from '../../src/engine/ownCompanies';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 47, startCapitalSEK: 3e9, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
function own(capital: number): { w: World; id: string; h: string } {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: capital + 5e7 }).world;
  w = applyAction(w, { type: 'formCompany', kind: 'operativ', name: 'Verkstaden AB', sector: 'verkstad', capitalSEK: capital }).world;
  return { w, id: ownCompaniesOf(w, 'p')[0].id, h: w.accounts.find((a) => a.type === 'HOLDING')!.id };
}
const co = (w: World, id: string) => w.companies.find((c) => c.id === id)!;
const qty = (w: World, h: string, id: string) => w.accounts.find((a) => a.id === h)!.positions.filter((p) => p.companyId === id).reduce((s, p) => s + p.qty, 0);

describe('börsnotering av eget bolag', () => {
  it('kräver eget kapital på minst 250 Mkr och en andel på 10–50 %', () => {
    expect(LIST_MIN_EQUITY_SEK).toBe(250e6);
    const { w, id } = own(1e8);
    expect(applyAction(w, { type: 'listOwnCompany', companyId: id, share: 0.3 }).error).toMatch(/250 Mkr/);
    const big = own(3e8);
    expect(applyAction(big.w, { type: 'listOwnCompany', companyId: big.id, share: 0.6 }).error).toMatch(/10 och 50/);
    expect(applyAction(big.w, { type: 'listOwnCompany', companyId: big.id, share: 0.3, actor: 'ai1' }).error).toMatch(/ditt eget/);
  });

  it('holdingbolaget säljer aktierna, får betalt och bolaget handlas efter teckningstiden', () => {
    const { w: w0, id, h } = own(3e8);
    const r = applyAction(w0, { type: 'listOwnCompany', companyId: id, share: 0.3 });
    expect(r.error).toBeUndefined();
    expect(applyAction(r.world, { type: 'listOwnCompany', companyId: id, share: 0.3 }).error).toMatch(/redan/);
    const cash0 = r.world.accounts.find((a) => a.id === h)!.cashSEK;
    let w = r.world;
    for (let d = 0; d < 12; d++) w = stepDay(w);
    expect(co(w, id).status).toBe('listed');
    expect(qty(w, h, id)).toBe(700_000);
    expect(w.accounts.find((a) => a.id === h)!.cashSEK).toBeGreaterThan(cash0 + 5e7);
    expect(co(w, id).founder).toBe('p');
  });
});
