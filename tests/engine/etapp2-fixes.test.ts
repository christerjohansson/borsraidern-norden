import { describe, it, expect } from 'vitest';
import { createWorld, stepDay, applyAction } from '../../src/engine/world';
import { iskTax } from '../../src/data/rules';
import { resolveOffer, registerOffer } from '../../src/engine/takeover';
import { initCompany, totalShares } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { Offer } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

const cfg = { mode: 'sandlåda' as const, seed: 3, startCapitalSEK: 1e7, aiCount: 0 as const, aiDifficulty: 'normal' as const, eventFrequency: 0, antitrust: true, playerName: 'T' };

describe('rättningar från granskningen av v0.1', () => {
  it('#8 blankning utan säkerhet nekas', () => {
    const w = createWorld(cfg, ALL_COMPANIES.slice(0, 5));
    const c = w.companies[0];
    const cls = c.shareClasses.find((s) => s.listed)!.cls;
    const qty = -Math.floor((1e7 * 3) / c.price); // blanka för ~3× kapitalet
    const r = applyAction(w, { type: 'order', accountId: 'p-af', companyId: c.id, cls, qty });
    expect(r.error).toMatch(/säkerhet/);
  });
  it('#9 ISK-schablon har golvet 1,25 %', () => {
    expect(iskTax(400_000, 0.001)).toBeCloseTo(100_000 * 0.0125 * 0.3, 5);
    expect(iskTax(400_000, 0.0255)).toBeCloseTo(1065, 0);
  });
  it('#10 historiken över bud är begränsad men öppna bud behålls', () => {
    let w = createWorld(cfg, ALL_COMPANIES.slice(0, 5));
    const old = Array.from({ length: 300 }, (_, i): Offer => ({ id: `x${i}`, bidder: 'p', accountId: 'p-af', companyId: w.companies[0].id, pricePerShare: 1, consideration: 'kontant', minAcceptance: 0.5, openDay: 0, closeDay: 0, mandatory: false, status: 'misslyckad' }));
    const open: Offer = { ...old[0], id: 'open', status: 'öppen', closeDay: 999 };
    w = stepDay({ ...w, offers: [...old, open] });
    expect(w.offers.length).toBeLessThanOrEqual(201);
    expect(w.offers.some((o) => o.id === 'open')).toBe(true);
  });
  it('#12 kontrollägaren uppdateras när en AI säljer in i ett bud', () => {
    const c = { ...initCompany(seed()), controllerId: 'ai' };
    const aiAcc = { ...newAccount('aa', 'ai', 'AF', 0), positions: [{ companyId: c.id, cls: 'A', qty: 5_000_000, avgCost: 100 }] };
    let w = makeWorld([c], [newAccount('pa', 'p', 'AF', 1e11), aiAcc]);
    w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00' }, { id: 'ai', name: 'AI', isHuman: false, color: '#0f0' }];
    const o: Offer = { id: 'o', bidder: 'p', accountId: 'pa', companyId: c.id, pricePerShare: 150, consideration: 'kontant', minAcceptance: 0, openDay: 100, closeDay: 110, mandatory: false, status: 'öppen' };
    w = registerOffer(w, o);
    w = resolveOffer({ ...w, day: 110 }, w.offers[0], () => 0.05); // bara 5 % av fria aktier, AI säljer allt
    expect(w.companies[0].controllerId).toBeNull();
  });
  it('kontanter ger inlåningsränta', () => {
    let w = createWorld(cfg, ALL_COMPANIES.slice(0, 5));
    const before = w.accounts.find((a) => a.id === 'p-af')!.cashSEK;
    w = stepDay(w);
    const rate = Math.max(0, w.macro.perCountry.SE.policyRate - 0.01);
    expect(w.accounts.find((a) => a.id === 'p-af')!.cashSEK).toBeCloseTo(before * (1 + rate / 252), 0);
  });
});
