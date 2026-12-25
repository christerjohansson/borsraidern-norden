import { describe, it, expect } from 'vitest';
import { applyAction, stepDay, createWorld } from '../../src/engine/world';
import { makeDilemma, applyChoice, rollDilemmas, discoverReserves, karmaOf } from '../../src/engine/capital/ethics';
import { initCompany } from '../../src/engine/company';
import { newAccount } from '../../src/engine/accounts';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { CompanyState, World } from '../../src/engine/types';
import { seed, makeWorld } from './helpers';

function setup(sector: CompanyState['sector'] = 'forsvar'): World {
  const c: CompanyState = { ...initCompany(seed({ sector })), controllerId: 'p' };
  const me = { ...newAccount('p-af', 'p', 'AF', 1e8), positions: [{ companyId: c.id, cls: 'A', qty: 10_000_000, avgCost: 100 }] };
  const w = makeWorld([c], [me]);
  w.players = [{ id: 'p', name: 'Du', isHuman: true, color: '#f00', karma: 0 }];
  return w;
}

describe('etiska dilemman', () => {
  it('lagligt val höjer karma och tar bort dilemmat', () => {
    let w = makeDilemma(setup(), 'muta');
    const d = w.dilemmas[0];
    expect(d.options.some((o) => !o.legal)).toBe(true);
    w = applyChoice(w, d.id, 'avboja');
    expect(karmaOf(w, 'p')).toBeGreaterThan(0);
    expect(w.dilemmas).toHaveLength(0);
  });
  it('olagligt val som upptäcks ger böter, sämre karma och näringsförbud vid mutor', () => {
    let w = makeDilemma(setup(), 'muta');
    const cash0 = w.accounts[0].cashSEK;
    w = applyChoice(w, w.dilemmas[0].id, 'betala', true);
    expect(karmaOf(w, 'p')).toBeLessThan(-20);
    expect(w.accounts[0].cashSEK).toBeLessThan(cash0);
    expect(w.players[0].banUntilDay).toBeGreaterThan(w.day);
    expect(w.news.some((n) => /Ekobrottsmyndigheten/.test(n.title))).toBe(true);
    expect(applyAction(w, { type: 'corp', actor: 'p', companyId: w.companies[0].id, op: { kind: 'rdBudget', pct: 0.05 } }).error).toMatch(/näringsförbud/);
  });
  it('val via action fungerar och okänt val nekas', () => {
    const w = makeDilemma(setup('olja'), 'miljo');
    expect(applyAction(w, { type: 'dilemma', id: w.dilemmas[0].id, choice: 'xyz' }).error).toBe('Okänt val.');
    expect(applyAction(w, { type: 'dilemma', id: w.dilemmas[0].id, choice: 'atgarda' }).error).toBeUndefined();
  });
  it('dilemman dyker upp för spelaren men aldrig fler än ett åt gången', () => {
    let w = createWorld({ mode: 'sandlåda', seed: 3, startCapitalSEK: 1e8, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 40));
    let seen = 0;
    for (let d = 0; d < 400; d++) { w = rollDilemmas({ ...w, day: d }); seen = Math.max(seen, w.dilemmas.length); }
    expect(seen).toBe(1);
  });
});

describe('dolda reserver', () => {
  it('styrelserummet kan ställa in dolda reserver och upptäckt ger kursfall och sämre karma', () => {
    let w = setup('verkstad');
    const r = applyAction(w, { type: 'corp', actor: 'p', companyId: w.companies[0].id, op: { kind: 'hiddenReserves', pct: 0.03 } });
    expect(r.error).toBeUndefined();
    w = { ...r.world, companies: r.world.companies.map((c) => ({ ...c, hiddenReserves: 1e8 })) };
    const p0 = w.companies[0].price;
    w = discoverReserves(w, w.companies[0].id);
    expect(w.companies[0].price).toBeLessThan(p0 * 0.9);
    expect(w.companies[0].hiddenReserves ?? 0).toBe(0);
    expect(karmaOf(w, 'p')).toBeLessThan(0);
  });
  it('dolda reserver jämnar ut kursreaktionen på rapporter', () => {
    const base = setup('verkstad');
    const run = (pct: number) => {
      let w: World = { ...base, day: 62, companies: base.companies.map((c) => ({ ...c, policy: { ...c.policy, hiddenPct: pct } })) };
      w = stepDay(w);
      w = { ...w, day: 125, companies: w.companies.map((c) => ({ ...c, ttmEbit: c.ttmEbit * 1.6, newsDrift: 0 })) };
      return stepDay(w).companies[0];
    };
    const plain = run(0), smooth = run(0.03);
    expect(Math.abs(smooth.newsDrift)).toBeLessThan(Math.abs(plain.newsDrift));
    expect(smooth.hiddenReserves ?? 0).toBeGreaterThan(0);
  });
});
