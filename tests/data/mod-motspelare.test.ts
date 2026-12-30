import { describe, it, expect } from 'vitest';
import { validateMod, MAX_MOD_PERSONAS } from '../../src/mods/schema';
import { newWorld } from '../../src/worker/protocol';
import { ALL_COMPANIES } from '../../src/data/companies';
import { buildView } from '../../src/worker/protocol';
import example from '../../docs/moddar/exempel-modd.json';
import type { GameConfig } from '../../src/engine/types';

const person = { name: 'Doris Dyrbar', country: 'FI', style: 'raider', color: '#aa3344', risk: 0.7, ethics: -0.2, sectors: ['skog'], trait: 'Köper skogsbolag', quote: 'Träd växer långsamt, priser fort.' };
const withPersons = (ps: unknown[]) => ({ ...JSON.parse(JSON.stringify(example)), personas: ps });
const errs = (x: unknown) => { const r = validateMod(x); return 'errors' in r ? r.errors : []; };
const cfg: GameConfig = { mode: 'sandlåda', seed: 9, startCapitalSEK: 1e8, aiCount: 2, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };

describe('motspelare i moddar', () => {
  it('en giltig motspelare får ett mod-id och kommer med i spelet först', () => {
    const r = validateMod(withPersons([person]));
    if ('errors' in r) throw new Error(r.errors.join('\n'));
    expect(r.mod.personas![0].id).toBe('mod-person-1');
    const res = newWorld({ ...cfg, mod: { name: '', hash: '', only: false } }, withPersons([person]), ALL_COMPANIES);
    if ('error' in res) throw new Error(res.error);
    const ai1 = res.world.players.find((p) => p.id === 'ai1')!;
    expect(ai1.name).toBe('Doris Dyrbar');
    expect(ai1.ai!.style).toBe('raider');
    expect(ai1.ai!.home).toBe('FI');
    const v = buildView(res.world, 0).players.find((p) => p.id === 'ai1')!;
    expect(v.trait).toBe('Köper skogsbolag');
    expect(v.person).toBe('Doris Dyrbar');
  });

  it('en modd med bara motspelare är giltig', () => {
    const m = withPersons([person]);
    delete m.companies;
    expect(errs({ ...m, companies: [] })).toEqual([]);
  });

  it('varje ogiltigt fält ger ett fel på svenska', () => {
    const bad = { name: '', country: 'XX', style: 'pirat', color: 'röd', risk: 2, ethics: -3, sectors: ['rymdfart'], trait: 'x'.repeat(81), quote: 'x'.repeat(141) };
    const e = errs(withPersons([bad]));
    for (const re of [/namn/, /land/, /stil/, /färg/, /riskvilja/, /etik/, /bransch/, /kännetecken/, /citat/]) expect(e.some((x) => re.test(x)), String(re)).toBe(true);
    expect(errs(withPersons(Array.from({ length: MAX_MOD_PERSONAS + 1 }, () => person)))[0]).toMatch(/högst/);
  });
});
