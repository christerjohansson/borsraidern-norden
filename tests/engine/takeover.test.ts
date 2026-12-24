import { describe, it, expect } from 'vitest';
import { acceptanceRate, validateOffer, registerOffer, resolveOffer, squeezeOut, settleBankruptcy } from '../../src/engine/takeover';
import { initCompany } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import type { Offer } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

const target = () => initCompany(seed()); // 100M aktier à 100 kr
const offer = (over: Partial<Offer> = {}): Offer => ({
  id: 'o1', bidder: 'p', accountId: 'pa', companyId: 'se-test', pricePerShare: 140, consideration: 'kontant',
  minAcceptance: 0.5, openDay: 100, closeDay: 120, mandatory: false, status: 'öppen', ...over,
});

describe('uppköp', () => {
  it('acceptans beror på premie och styrelsens rekommendation', () => {
    expect(acceptanceRate(0, false, false)).toBeLessThan(0.2);
    expect(acceptanceRate(0.4, true, false)).toBeGreaterThan(0.8);
    expect(acceptanceRate(0.4, true, true)).toBeLessThan(acceptanceRate(0.4, true, false));
  });
  it('högre konkurrerande bud överbjuder det första', () => {
    let w = makeWorld([target()], [newAccount('pa', 'p', 'AF', 1e11), newAccount('aa', 'ai', 'AF', 1e11)]);
    w = registerOffer(w, offer());
    w = registerOffer(w, offer({ id: 'o2', bidder: 'ai', accountId: 'aa', pricePerShare: 150 }));
    expect(w.offers.find((o) => o.id === 'o1')!.status).toBe('överbjuden');
    expect(w.offers.find((o) => o.id === 'o2')!.status).toBe('öppen');
  });
  it('budpliktsbud under högsta betalda pris senaste 6 mån är ogiltigt', () => {
    const c = { ...target(), highestPaid: { p: { price: 130, day: 50 } } };
    const w = makeWorld([c], [newAccount('pa', 'p', 'AF', 1e11)]);
    expect(validateOffer(offer({ mandatory: true, minAcceptance: 0, pricePerShare: 120 }), w)).toMatch(/högsta/);
    expect(validateOffer(offer({ mandatory: true, minAcceptance: 0, pricePerShare: 130 }), w)).toBeNull();
  });
  it('budpliktsbud får inte ha acceptansvillkor', () => {
    const w = makeWorld([target()], [newAccount('pa', 'p', 'AF', 1e11)]);
    expect(validateOffer(offer({ mandatory: true, minAcceptance: 0.5 }), w)).toMatch(/villkor/);
  });
  it('bud kräver finansiering', () => {
    const w = makeWorld([target()], [newAccount('pa', 'p', 'AF', 1e6)]);
    expect(validateOffer(offer(), w)).toMatch(/finansiering|täckning/i);
  });
  it('fullföljt bud över 90 % leder till tvångsinlösen och avnotering', () => {
    const c = target();
    const human = newAccount('ha', 'h', 'AF', 0);
    human.positions = [{ companyId: c.id, cls: 'B', qty: 1_000_000, avgCost: 100 }];
    const shorter = newAccount('sa', 's', 'AF', 1e9);
    shorter.positions = [{ companyId: c.id, cls: 'B', qty: -500_000, avgCost: 100 }];
    let w = makeWorld([c], [newAccount('pa', 'p', 'AF', 1e11), human, shorter]);
    w = registerOffer(w, offer({ pricePerShare: 200, minAcceptance: 0.9 }));
    w = { ...w, day: 120 };
    w = resolveOffer(w, w.offers[0], () => 0.99);
    const co = w.companies[0];
    expect(co.status).toBe('delisted');
    expect(co.controllerId).toBe('p');
    const h = w.accounts.find((a) => a.id === 'ha')!;
    expect(h.positions).toHaveLength(0);
    expect(h.cashSEK).toBeCloseTo(200 * 1_000_000, 0);
    const s = w.accounts.find((a) => a.id === 'sa')!;
    expect(s.positions).toHaveLength(0);
    expect(s.cashSEK).toBeCloseTo(1e9 - 200 * 500_000, 0);
    const p = w.accounts.find((a) => a.id === 'pa')!;
    expect(p.positions.reduce((a, x) => a + x.qty, 0)).toBe(100_000_000);
  });
  it('misslyckat villkorat bud flyttar inga aktier', () => {
    let w = makeWorld([target()], [newAccount('pa', 'p', 'AF', 1e11)]);
    w = registerOffer(w, offer({ pricePerShare: 101, minAcceptance: 0.9 }));
    w = resolveOffer({ ...w, day: 120 }, w.offers[0], () => 0.1);
    expect(w.offers[0].status).toBe('misslyckad');
    expect(w.accounts[0].positions).toHaveLength(0);
  });
  it('konkurs: innehav blir värdelösa och blankningar stängs med vinst', () => {
    const c = target();
    const longA = newAccount('la', 'l', 'AF', 0); longA.positions = [{ companyId: c.id, cls: 'B', qty: 1000, avgCost: 100 }];
    const shortA = newAccount('sa', 's', 'AF', 1e6); shortA.positions = [{ companyId: c.id, cls: 'B', qty: -1000, avgCost: 100 }];
    const w = settleBankruptcy(makeWorld([c], [longA, shortA]), c.id);
    expect(w.accounts[0].positions).toHaveLength(0);
    expect(w.accounts[0].realizedGainsYTD).toBeCloseTo(-100_000, 0);
    expect(w.accounts[1].positions).toHaveLength(0);
    expect(w.accounts[1].realizedGainsYTD).toBeCloseTo(100_000, 0);
    expect(w.companies[0].status).toBe('bankrupt');
  });
});
