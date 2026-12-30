import { describe, it, expect } from 'vitest';
import { createWorld, applyAction, stepDay } from '../../src/engine/world';
import { ownCompaniesOf } from '../../src/engine/ownCompanies';
import { ceoCandidates, boardSkill, stepOwnCompanies, FIRE_AFTER } from '../../src/engine/ownBoard';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 43, startCapitalSEK: 3e9, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
function own(): { w: World; id: string } {
  let w = applyAction(createWorld(cfg), { type: 'foundHolding', name: 'Test Invest AB' }).world;
  w = applyAction(w, { type: 'holdingContribution', amountSEK: 1e8 }).world;
  w = applyAction(w, { type: 'formCompany', kind: 'operativ', name: 'Verkstaden AB', sector: 'verkstad', capitalSEK: 5e7 }).world;
  return { w, id: ownCompaniesOf(w, 'p')[0].id };
}
const co = (w: World, id: string) => w.companies.find((c) => c.id === id)!;

describe('vd och styrelse i egna bolag', () => {
  it('tre vd-kandidater med skicklighet och lön, samma under hela kvartalet', () => {
    const { w, id } = own();
    const k = ceoCandidates(w, co(w, id));
    expect(k).toHaveLength(3);
    for (const x of k) { expect(x.skill).toBeGreaterThanOrEqual(-1); expect(x.skill).toBeLessThanOrEqual(1); expect(x.salarySEK).toBeGreaterThan(0); }
    expect(ceoCandidates({ ...w, day: w.day + 10 }, co(w, id))).toEqual(k);
    expect(ceoCandidates({ ...w, day: w.day + 63 }, co(w, id))).not.toEqual(k);
  });

  it('anställer en vd ur kandidaterna; lönen betalas varje kvartal', () => {
    const { w, id } = own();
    const k = ceoCandidates(w, co(w, id))[1];
    const r = applyAction(w, { type: 'hireCeo', companyId: id, index: 1 });
    expect(r.error).toBeUndefined();
    expect(co(r.world, id).ceo).toEqual({ name: k.name, skill: k.skill });
    expect(co(r.world, id).ceoSalarySEK).toBe(k.salarySEK);
    const q = stepOwnCompanies({ ...r.world, day: 63 });
    expect(co(r.world, id).cash - co(q, id).cash).toBeCloseTo(k.salarySEK / 4, 0);
    expect(applyAction(w, { type: 'hireCeo', companyId: id, index: 5 }).error).toBeTruthy();
  });

  it('bara ägaren kan anställa vd och utse styrelse, och bara i egna bolag', () => {
    const { w, id } = own();
    expect(applyAction(w, { type: 'hireCeo', companyId: id, index: 0, actor: 'ai1' }).error).toMatch(/ditt eget/);
    const listed = w.companies.find((c) => c.status === 'listed')!;
    expect(applyAction(w, { type: 'setBoard', companyId: listed.id, size: 5, chair: 'du' }).error).toMatch(/ditt eget/);
  });

  it('styrelsen har 3–7 ledamöter och höjer marginalen med sin kompetens', () => {
    const { w, id } = own();
    expect(applyAction(w, { type: 'setBoard', companyId: id, size: 2, chair: 'du' }).error).toMatch(/3–7/);
    const r = applyAction(w, { type: 'setBoard', companyId: id, size: 5, chair: 'ledamot' });
    expect(r.error).toBeUndefined();
    const b = co(r.world, id).board!;
    expect(b.members).toHaveLength(5);
    expect(b.chair).toBe(b.members[0].name);
    expect(boardSkill(co(r.world, id))).toBeGreaterThan(-1);
    expect(co(applyAction(w, { type: 'setBoard', companyId: id, size: 3, chair: 'du' }).world, id).board!.chair).toBe('du');
  });

  it('en oberoende styrelse avsätter en anställd vd efter fyra förlustkvartal, men inte när du är ordförande', () => {
    const { w: w0, id } = own();
    let w = applyAction(w0, { type: 'hireCeo', companyId: id, index: 0 }).world;
    const losing = (x: World): World => ({ ...x, companies: x.companies.map((c) => (c.id === id ? { ...c, ttmNetIncome: -1e6 } : c)) });
    let led = applyAction(w, { type: 'setBoard', companyId: id, size: 5, chair: 'ledamot' }).world;
    const name = co(led, id).ceo.name;
    for (let q = 1; q <= FIRE_AFTER; q++) led = stepOwnCompanies(losing({ ...led, day: 63 * q }));
    expect(co(led, id).ceo.name).not.toBe(name);
    expect(led.news.some((n) => n.title.includes('avsätter'))).toBe(true);
    let mine = applyAction(w, { type: 'setBoard', companyId: id, size: 5, chair: 'du' }).world;
    for (let q = 1; q <= FIRE_AFTER; q++) mine = stepOwnCompanies(losing({ ...mine, day: 63 * q }));
    expect(co(mine, id).ceo.name).toBe(name);
  });

  it('dagssteget betalar vd:n', () => {
    const { w: w0, id } = own();
    let w = applyAction(w0, { type: 'hireCeo', companyId: id, index: 0 }).world;
    for (let d = 0; d < 64; d++) w = stepDay(w);
    expect(co(w, id).ceoSalaryPaidSEK ?? 0).toBeGreaterThan(0);
  });
});
