import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateMod, type ModFile } from '../../src/mods/schema';
import { newWorld, initialState, handleMessage } from '../../src/worker/protocol';
import { stepDay, continueGame } from '../../src/engine/world';
import { rollEvents, EVENT_TEMPLATES } from '../../src/engine/events';
import { createRng } from '../../src/engine/rng';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { GameConfig, World } from '../../src/engine/types';

const raw = JSON.parse(readFileSync('docs/moddar/exempel-scenario.json', 'utf8'));
const mod = (patch: object = {}): Record<string, unknown> => ({ ...structuredClone(raw), ...patch });
const sc = (patch: object) => mod({ scenario: { ...structuredClone(raw.scenario), ...patch } });
const errs = (m: unknown) => { const v = validateMod(m); return 'errors' in v ? v.errors.join('\n') : ''; };
const cfg: GameConfig = { mode: 'spel', goal: 'rikast10ar', seed: 7, startCapitalSEK: 1, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T', scenario: true, mod: { name: '', hash: '', only: false } };
const play = (m: unknown, c = cfg): World => { const r = newWorld(c, m, ALL_COMPANIES); if ('error' in r) throw new Error(r.error); return r.world; };

describe('moddar version 2', () => {
  it('exemplet är giltigt och behåller händelser och scenario', () => {
    const v = validateMod(raw) as { mod: ModFile };
    expect(errs(raw)).toBe('');
    expect(v.mod.version).toBe(2);
    expect(v.mod.events).toHaveLength(1);
    expect(v.mod.scenario!.steps.map((s) => s.day)).toEqual([10, 40, 80]);
  });
  it('version 1 får inte ha händelser eller scenario', () => expect(errs(mod({ version: 1 }))).toMatch(/version": 2/));
  it('avvisar orimliga värden, okända bolag och prototypnycklar', () => {
    const e = raw.events[0];
    expect(errs(mod({ events: [{ ...e, effect: { sectorDemand: 9 } }] }))).toMatch(/sectorDemand/);
    expect(errs(mod({ events: [{ ...e, effect: { sentiment: 'NaN' } }] }))).toMatch(/sentiment/);
    expect(errs(mod({ events: [{ ...e, effect: {} }] }))).toMatch(/ändra något/);
    expect(errs(mod({ events: [e, e] }))).toMatch(/unikt/);
    expect(errs(mod({ events: [{ ...e, sectors: ['constructor'] }] }))).toMatch(/branscher/);
    expect(errs(sc({ goal: { kind: 'kontroll', companyId: 'finns-inte' } }))).toMatch(/companyId/);
    expect(errs(sc({ days: 5 }))).toMatch(/days/);
    expect(errs(sc({ steps: [{ day: 200, title: 'x', body: 'y', tone: 'neutral' }] }))).toMatch(/steg 1: day/);
    expect(errs(sc({ steps: [{ day: 5, title: 'x', body: 'y', tone: 'neutral', effect: { companies: { toString: { price: 2 } } } }] }))).toMatch(/finns inte/);
    expect(errs(sc({ steps: [{ day: 5, title: 'x', body: 'y', tone: 'neutral', effect: { companies: { 'mod-orust-varv': { price: 0 } } } }] }))).toMatch(/price/);
    expect(errs(mod({ companies: undefined, events: undefined, scenario: { ...raw.scenario, goal: { kind: 'index' }, start: undefined, steps: [] } }))).toBe('');
  });
  it('scenariot bestämmer startläget, kör stegen på rätt dag och slutar med ett resultat', () => {
    let w = play(raw);
    expect(w.config).toMatchObject({ mode: 'sandlåda', startCapitalSEK: 1e8, aiCount: 2, eventFrequency: 0.5 });
    expect(w.news.at(-1)!.title).toBe('Stormen över Västkusten');
    w = { ...w, config: { ...w.config, eventFrequency: 0 } };
    while (w.day < 10) w = stepDay(w);
    expect(w.news.some((n) => n.day === 10 && n.title === 'Försäkringsbolagen räknar skadorna')).toBe(true);
    while (w.status === 'pågår') w = stepDay(w);
    expect(w.day).toBe(126);
    expect(w.status).toBe('förlorat');
    expect(w.scenarioState!.result!.passed).toBe(false);
    const on = stepDay(continueGame(w));
    expect(on.status).toBe('pågår');
    for (const c of on.companies) expect(Number.isFinite(c.price)).toBe(true);
  }, 60_000);
  it('ett förmögenhetsmål klaras samma dag som det nås', () => {
    let w = play(sc({ goal: { kind: 'formogenhet', valueSEK: 2e8 } }));
    w = stepDay(w);
    expect(w.status).toBe('pågår');
    w = stepDay({ ...w, accounts: w.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: 3e8 } : a)) });
    expect(w.scenarioState!.result!.passed).toBe(true);
  });
  it('egna händelser blandas med spelets', () => {
    const w = { ...play(raw), config: { ...cfg, eventFrequency: 100 } };
    const own = { ...raw.events[0], titleSv: 'Egen händelse', bodySv: 'x', weight: 1e6 };
    const r = rollEvents({ ...w, modFile: { ...w.modFile!, events: [own] } }, createRng(1));
    expect(EVENT_TEMPLATES.some((t) => t.titleSv === 'Egen händelse')).toBe(false);
    for (let s = 1; s < 5; s++) { const x = rollEvents({ ...w, modFile: { ...w.modFile!, events: [own] } }, createRng(s)); if (x.news.length) expect(x.news[0].title).toBe('Egen händelse'); }
    expect(r).toBeDefined();
  });
  it('scenariot kan inte kombineras med andra lägen, och målbolaget måste finnas', () => {
    const bad = (c: Partial<GameConfig>, m: unknown = raw) => handleMessage(initialState(), { t: 'new', cfg: { ...cfg, ...c }, mod: m as ModFile }).out[0];
    expect(bad({ campaign: { chapter: 'itbubblan' } })).toMatchObject({ t: 'error' });
    expect(bad({ mod: { name: '', hash: '', only: true } }, sc({ goal: { kind: 'kontroll', companyId: ALL_COMPANIES[0].id } }))).toMatchObject({ t: 'error' });
    expect(handleMessage(initialState(), { t: 'new', cfg }).out[0]).toMatchObject({ t: 'error' });
  });
});
