import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay, netWorthSEK } from '../../src/engine/world';
import { OWN_MIN_HOLDING_SEK, LICENSE_DAYS, minCapitalSEK, ownCompaniesOf } from '../../src/engine/ownCompanies';
import { controls } from '../../src/engine/corporate';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 41, startCapitalSEK: 3e9, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
function holding(cash: number): { w: World; h: string } {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: cash }).world;
  return { w, h: w.accounts.find((a) => a.type === 'HOLDING')!.id };
}
const acc = (w: World, id: string) => w.accounts.find((a) => a.id === id)!;

describe('egna bolag', () => {
  it('kräver ett holdingbolag värt minst 25 Mkr och pengar till kapitalet', () => {
    expect(OWN_MIN_HOLDING_SEK).toBe(25e6);
    expect(applyAction(createWorld(cfg), { type: 'formCompany', kind: 'operativ', name: 'Nytt AB', sector: 'verkstad', capitalSEK: 1e7 }).error).toMatch(/holdingbolag/);
    const { w: small } = holding(1e7);
    expect(applyAction(small, { type: 'formCompany', kind: 'operativ', name: 'Nytt AB', sector: 'verkstad', capitalSEK: 5e6 }).error).toMatch(/25 Mkr/);
    const { w } = holding(5e7);
    expect(applyAction(w, { type: 'formCompany', kind: 'operativ', name: 'Nytt AB', sector: 'verkstad', capitalSEK: 9e7 }).error).toMatch(/kassa/);
    expect(applyAction(w, { type: 'formCompany', kind: 'operativ', name: '', sector: 'verkstad', capitalSEK: 1e7 }).error).toMatch(/namn/);
  });

  it('ett operativt bolag ägs helt av holdingbolaget och pengarna finns kvar', () => {
    const { w, h } = holding(5e7);
    const before = netWorthSEK(w, 'p');
    const r = applyAction(w, { type: 'formCompany', kind: 'operativ', name: 'Verkstaden AB', sector: 'verkstad', capitalSEK: 2e7 });
    expect(r.error).toBeUndefined();
    const own = ownCompaniesOf(r.world, 'p');
    expect(own).toHaveLength(1);
    const c = own[0];
    expect(c.status).toBe('delisted');
    expect(c.founder).toBe('p');
    expect(c.ownKind).toBe('operativ');
    expect(c.sector).toBe('verkstad');
    expect(acc(r.world, h).cashSEK).toBeCloseTo(acc(w, h).cashSEK - 2e7, 0);
    expect(acc(r.world, h).positions.find((p) => p.companyId === c.id)!.qty).toBe(1_000_000);
    expect(controls(r.world, 'p', c)).toBe(true);
    expect(netWorthSEK(r.world, 'p')).toBeCloseTo(before, -3);
    expect(r.world.news.at(-1)!.title).toContain('Verkstaden AB');
  });

  it('ett investmentbolag får pengarna på sitt investeringskonto och kan köpa aktier', () => {
    const { w } = holding(5e7);
    const r = applyAction(w, { type: 'formCompany', kind: 'invest', name: 'Placera AB', capitalSEK: 3e7 });
    expect(r.error).toBeUndefined();
    const c = ownCompaniesOf(r.world, 'p')[0];
    expect(c.sector).toBe('investmentbolag');
    const inv = acc(r.world, c.investAccountId!);
    expect(inv.cashSEK).toBeCloseTo(3e7, 0);
    const t = r.world.companies.find((x) => x.status === 'listed' && x.currency === 'SEK')!;
    const buy = applyAction(r.world, { type: 'order', accountId: inv.id, companyId: t.id, cls: t.shareClasses.find((s) => s.listed)!.cls, qty: 100 });
    expect(buy.error).toBeUndefined();
  });

  it('bank och försäkringsbolag kräver startkapital och arbetar först när tillståndet är klart', () => {
    const { w } = holding(2e8);
    const minBank = minCapitalSEK(w, 'bank');
    expect(minBank).toBeCloseTo(5e6 * w.macro.fx.EUR, -3);
    expect(minCapitalSEK(w, 'forsakring')).toBeCloseTo(4e6 * w.macro.fx.EUR, -3);
    expect(applyAction(w, { type: 'formCompany', kind: 'bank', name: 'Min Bank AB', capitalSEK: minBank * 0.9 }).error).toMatch(/startkapital/);
    let x = applyAction(w, { type: 'formCompany', kind: 'bank', name: 'Min Bank AB', capitalSEK: minBank * 1.2 }).world;
    x = applyAction(x, { type: 'formCompany', kind: 'forsakring', name: 'Min Försäkring AB', capitalSEK: minCapitalSEK(w, 'forsakring') * 1.5 }).world;
    const [bank, ins] = ownCompaniesOf(x, 'p');
    expect(bank.sector).toBe('bank');
    expect(ins.sector).toBe('forsakring');
    expect(bank.licenseDay).toBe(x.day + LICENSE_DAYS);
    expect(bank.bank).toBeTruthy();
    const book0 = JSON.stringify(bank.bank);
    for (let d = 0; d < 63; d++) x = stepDay(x);
    const b1 = ownCompaniesOf(x, 'p')[0];
    // Kvartalet (dag 63) kommer efter tillståndet (dag 60), så banken har börjat arbeta.
    expect(JSON.stringify(b1.bank)).not.toBe(book0);
    expect(x.news.some((n) => n.title.includes('Min Bank AB') && /tillstånd/i.test(n.title))).toBe(true);
  });

  it('banken gör inget före tillståndet', () => {
    const { w } = holding(2e8);
    let x = applyAction(w, { type: 'formCompany', kind: 'bank', name: 'Tidig Bank AB', capitalSEK: minCapitalSEK(w, 'bank') * 1.1 }).world;
    const book0 = JSON.stringify(ownCompaniesOf(x, 'p')[0].bank);
    x = { ...x, companies: x.companies.map((c) => (c.founder === 'p' ? { ...c, licenseDay: 1000 } : c)) };
    for (let d = 0; d < 64; d++) x = stepDay(x);
    expect(JSON.stringify(ownCompaniesOf(x, 'p')[0].bank)).toBe(book0);
  });
});
