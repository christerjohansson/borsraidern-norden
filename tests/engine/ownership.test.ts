import { describe, it, expect } from 'vitest';
import { capitalShare, voteShare, checkThresholds } from '../../src/engine/ownership';
import { initCompany } from '../../src/engine/company';
import type { Holding } from '../../src/engine/types';
import { seed } from './helpers';

const c = initCompany(seed()); // A: 10M x 10 röster, B: 90M x 1 => 190M röster
const kinds = (ev: { kind: string }[]) => ev.map((e) => e.kind);

describe('ägande', () => {
  it('räknar kapital- och röstandel med A/B-aktier', () => {
    const h: Holding[] = [{ owner: 'p', companyId: c.id, cls: 'A', qty: 6_000_000 }];
    expect(capitalShare(h, 'p', c)).toBeCloseTo(0.06, 5);
    expect(voteShare(h, 'p', c, {})).toBeCloseTo(60 / 190, 5);
  });
  it('räknar in innehav via kontrollerade bolag', () => {
    const h: Holding[] = [
      { owner: 'p', companyId: c.id, cls: 'B', qty: 10_000_000 },
      { owner: 'company:se-hold', companyId: c.id, cls: 'B', qty: 20_000_000 },
    ];
    expect(voteShare(h, 'p', c, { 'se-hold': 'p' })).toBeCloseTo(30 / 190, 5);
  });
});

describe('regelkontroller', () => {
  it('Sverige: budplikt vid 30 %', () => {
    expect(kinds(checkThresholds(0.29, 0.31, 0.2, 'SE', 'p', 'x'))).toContain('budplikt');
    expect(kinds(checkThresholds(0.31, 0.35, 0.2, 'SE', 'p', 'x'))).not.toContain('budplikt');
  });
  it('Norge: budplikt vid ⅓, 40 % och 50 %', () => {
    expect(kinds(checkThresholds(0.33, 0.34, 0.3, 'NO', 'p', 'x'))).toContain('budplikt');
    expect(kinds(checkThresholds(0.39, 0.41, 0.3, 'NO', 'p', 'x'))).toContain('budplikt');
    expect(kinds(checkThresholds(0.49, 0.51, 0.3, 'NO', 'p', 'x'))).toContain('budplikt');
  });
  it('Finland: budplikt vid 50 %', () => {
    expect(kinds(checkThresholds(0.49, 0.51, 0.3, 'FI', 'p', 'x'))).toContain('budplikt');
  });
  it('flaggning åt båda håll', () => {
    expect(checkThresholds(0.04, 0.11, 0.11, 'SE', 'p', 'x').filter((e) => e.kind === 'flagga').length).toBe(2);
    expect(checkThresholds(0.11, 0.04, 0.04, 'SE', 'p', 'x').filter((e) => e.kind === 'flagga').length).toBe(2);
  });
  it('tvångsinlösen kräver över 90 % av både röster och kapital', () => {
    expect(kinds(checkThresholds(0.85, 0.91, 0.89, 'SE', 'p', 'x'))).not.toContain('tvangsinlosen_ratt');
    expect(kinds(checkThresholds(0.85, 0.92, 0.91, 'SE', 'p', 'x'))).toContain('tvangsinlosen_ratt');
  });
  it('A-aktier kan ge budplikt med låg kapitalandel', () => {
    const h: Holding[] = [{ owner: 'p', companyId: c.id, cls: 'A', qty: 6_000_000 }];
    const v = voteShare(h, 'p', c, {});
    expect(kinds(checkThresholds(0, v, capitalShare(h, 'p', c), 'SE', 'p', c.id))).toContain('budplikt');
  });
});
