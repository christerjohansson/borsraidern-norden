import { describe, it, expect } from 'vitest';
import { newAccount, placeOrder, marginStatus, forceLiquidate, yearEndTax, maxLtvFor, portfolioValueSEK } from '../../src/engine/accounts';
import { initCompany } from '../../src/engine/company';
import { initialMacro } from '../../src/engine/macro';
import { seed } from './helpers';

const m = initialMacro();
const big = initCompany(seed({ list: 'Large' }));
const tiny = initCompany(seed({ id: 'se-fn', list: 'FirstNorth', marketCap: 0.2e9 }));

describe('konton och order', () => {
  it('nekar köp utan täckning', () => {
    const acc = newAccount('a', 'p', 'AF', 1000);
    const { result } = placeOrder(acc, big, 'B', 100, m, 0);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/täckning|pengar/i);
  });
  it('köp minskar kassan med pris × antal + courtage', () => {
    const acc = newAccount('a', 'p', 'AF', 1_000_000);
    const { acc: a2, result } = placeOrder(acc, big, 'B', 1000, m, 0);
    expect(result.ok).toBe(true);
    expect(result.fee).toBeCloseTo(Math.max(39, result.avgPrice * 1000 * 0.0005), 5);
    expect(a2.cashSEK).toBeCloseTo(1_000_000 - result.avgPrice * 1000 - result.fee, 5);
    expect(a2.positions[0].qty).toBe(1000);
  });
  it('AF: 30 % skatt på realiserad vinst', () => {
    const acc = { ...newAccount('a', 'p', 'AF', 0), realizedGainsYTD: 10_000 };
    expect(yearEndTax(acc, 0.0255)).toBeCloseTo(3000, 5);
  });
  it('ISK: schablonskatt 1 065 kr på snitt 400 000 kr', () => {
    const acc = { ...newAccount('a', 'p', 'ISK', 0), iskCapitalSamples: [400_000, 400_000, 400_000, 400_000] };
    expect(yearEndTax(acc, 0.0255)).toBeCloseTo(1065, 0);
  });
  it('blankning är inte tillåten på ISK', () => {
    const acc = newAccount('a', 'p', 'ISK', 1_000_000);
    const { result } = placeOrder(acc, big, 'B', -100, m, 0);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/ISK/);
  });
  it('blankning på AF ger negativt innehav och kassa', () => {
    const acc = newAccount('a', 'p', 'AF', 1_000_000);
    const { acc: a2, result } = placeOrder(acc, big, 'B', -100, m, 0);
    expect(result.ok).toBe(true);
    expect(a2.positions[0].qty).toBe(-100);
  });
  it('marginalkrav och tvångsförsäljning sänker belåningen utan negativa innehav', () => {
    let acc = newAccount('a', 'p', 'AF', 1_000_000);
    acc = placeOrder({ ...acc, loanSEK: 900_000, cashSEK: 1_900_000 }, big, 'B', 18_000, m, 0).acc;
    const crashed = { ...big, price: big.price * 0.6 };
    const st = marginStatus(acc, [crashed], m);
    expect(st.call).toBe(true);
    const after = forceLiquidate(acc, [crashed], m);
    const st2 = marginStatus(after, [crashed], m);
    expect(st2.call).toBe(false);
    for (const p of after.positions) expect(p.qty).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(portfolioValueSEK(after, [crashed], m))).toBe(true);
  });
  it('max belåning per lista', () => {
    expect(maxLtvFor('Large')).toBe(0.5);
    expect(maxLtvFor('Mid')).toBe(0.3);
    expect(maxLtvFor('FirstNorth')).toBe(0);
  });
  it('stort köp i illikvitt småbolag ger slippage och delfyllnad', () => {
    const acc = newAccount('a', 'p', 'AF', 1e9);
    const want = Math.round(0.3 * 2_000_000);
    const { result } = placeOrder(acc, tiny, 'B', want, m, 0);
    expect(result.ok).toBe(true);
    expect(result.filledQty).toBeLessThan(want);
    expect(result.avgPrice).toBeGreaterThan(tiny.price);
  });
});
