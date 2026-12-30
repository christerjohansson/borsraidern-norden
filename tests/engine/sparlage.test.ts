import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { SAVER_MONTH } from '../../src/engine/saver';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 81, startCapitalSEK: 10_000, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test', saver: { monthlySEK: 1000, fund: 'FND:fnd-norden' } };
const isk = (w: World) => w.accounts.find((a) => a.id === 'p-isk')!;

describe('sparläge', () => {
  it('startkapitalet ligger på ISK och räknas som insatt', () => {
    const w = createWorld(cfg);
    expect(isk(w).cashSEK).toBe(10_000);
    expect(w.accounts.find((a) => a.id === 'p-af')!.cashSEK).toBe(0);
    expect(w.saverState!.depositedSEK).toBe(10_000);
  });
  it('sätter in månadsbeloppet på ISK och köper fonden', () => {
    let w = createWorld(cfg);
    for (let d = 0; d < SAVER_MONTH; d++) w = stepDay(w);
    expect(w.saverState!.depositedSEK).toBe(11_000);
    const units = isk(w).derivs!.find((p) => p.key === 'FND:fnd-norden')?.qty ?? 0;
    expect(units).toBeGreaterThan(0);
    expect(isk(w).cashSEK).toBeLessThan(1000); // startkapital och insättning köper fonden
    for (let d = 0; d < SAVER_MONTH * 11; d++) w = stepDay(w);
    expect(w.saverState!.depositedSEK).toBe(22_000);
  });
  it('utan vald fond stannar pengarna på kontot', () => {
    let w = createWorld({ ...cfg, saver: { monthlySEK: 500 } });
    for (let d = 0; d < SAVER_MONTH; d++) w = stepDay(w);
    expect(isk(w).cashSEK).toBeCloseTo(10_500, -2); // startkapital, insättning och lite ränta
  });
  it('har inga uppköp, ingen belåning och inga derivat', () => {
    const w = createWorld(cfg);
    const c = w.companies.find((x) => x.status === 'listed')!;
    expect(applyAction(w, { type: 'offer', offer: { bidder: 'p', accountId: 'p-af', companyId: c.id, pricePerShare: c.price * 1.3, consideration: 'kontant', minAcceptance: 0.5, durationDays: 20 } }).error).toMatch(/Sparläget/);
    expect(applyAction(w, { type: 'borrow', accountId: 'p-af', amountSEK: 1000 }).error).toMatch(/Sparläget/);
    expect(applyAction(w, { type: 'foundHolding', name: 'X AB' }).error).toMatch(/Sparläget/);
    expect(applyAction(w, { type: 'deriv', accountId: 'p-af', key: 'CRY:BTC', qty: 1 }).error).toMatch(/fonder/);
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    expect(applyAction(w, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty: Math.ceil(20_000 / c.price) }).error).toMatch(/låna|kassa|Otillräcklig/i);
    expect(applyAction(w, { type: 'deriv', accountId: 'p-af', key: 'FND:fnd-norden', qty: 10 }).error).toMatch(/låna|kassa|Otillräcklig|Säkerheten/i); // AF är tomt i sparläget
    expect(applyAction(w, { type: 'deriv', accountId: 'p-isk', key: 'FND:fnd-norden', qty: 10 }).error).toBeUndefined();
  });
  it('månadsbeloppet och fonden kan ändras', () => {
    const w = createWorld(cfg);
    const r = applyAction(w, { type: 'saverSettings', monthlySEK: 2500, fund: 'FND:fnd-ranta' });
    expect(r.error).toBeUndefined();
    expect(r.world.config.saver).toEqual({ monthlySEK: 2500, fund: 'FND:fnd-ranta' });
    expect(applyAction(w, { type: 'saverSettings', monthlySEK: 100_000 }).error).toMatch(/50 000/);
    expect(applyAction(w, { type: 'saverSettings', monthlySEK: 1000, fund: 'FND:finnsinte' }).error).toMatch(/fond/);
    expect(applyAction(createWorld({ ...cfg, saver: undefined }), { type: 'saverSettings', monthlySEK: 1000 }).error).toBeTruthy();
  });
});
