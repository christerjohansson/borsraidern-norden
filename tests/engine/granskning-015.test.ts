// Rättelser efter granskningen av 0.15.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateMod, type ModFile } from '../../src/mods/schema';
import { buildView, handleMessage, initialState } from '../../src/worker/protocol';
import { applyAction, controlledMarketCapShare, createWorld, stepDay } from '../../src/engine/world';
import { HOTSEAT_IDS, hotseatAwards, joinNames } from '../../src/engine/hotseat';
import { stepElections, nextElection } from '../../src/engine/elections';
import { validateWorld } from '../../src/save/validate';
import type { GameConfig, World } from '../../src/engine/types';

const raw = JSON.parse(readFileSync('docs/moddar/exempel-scenario.json', 'utf8'));
const checked = (m: unknown): ModFile => { const v = validateMod(m); if ('errors' in v) throw new Error(v.errors.join()); return v.mod; };
const base: GameConfig = { mode: 'sandlåda', seed: 7, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'T' };
const start = (cfg: Partial<GameConfig>, mod?: unknown) => handleMessage(initialState(), { t: 'new', cfg: { ...base, ...cfg }, ...(mod ? { mod: mod as ModFile } : {}) });
const sc = (patch: object) => ({ ...structuredClone(raw), scenario: { ...structuredClone(raw.scenario), steps: [], start: undefined, goal: { kind: 'index' }, aiCount: 0, eventFrequency: 0, ...patch } });
const play = (m: unknown): World => { const r = start({ scenario: true, mod: { name: '', hash: '', only: false } }, m); if (!r.state.world) throw new Error(JSON.stringify(r.out)); return r.state.world; };
const hs = (n = 2): GameConfig => ({ ...base, hotseat: { seats: ['Ada', 'Bo', 'Cia'].slice(0, n).map((name, i) => ({ id: HOTSEAT_IDS[i], name, color: '#336699' })), years: 1, turnDays: 63 } });

describe('granskningen av 0.15', () => {
  it('1: en kontrollerad modd går att kontrollera igen, starta och spela om', () => {
    const m = checked(raw);
    expect(checked(m)).toEqual(m);
    expect(play(m).modFile!.events).toHaveLength(1);
    const { scenario: _s, ...events } = m;
    let s = start({ eventFrequency: 1, classroom: { code: 'x', years: 1 }, mod: { name: '', hash: '', only: false } }, events).state;
    s = handleMessage(s, { t: 'tick', days: 63 }).state;
    const file = handleMessage(s, { t: 'result' }).out[0];
    expect(file.t).toBe('result');
    const v = handleMessage(initialState(), { t: 'verify', file: JSON.parse(JSON.stringify((file as { file: unknown }).file)), index: 0 } as never).out[0] as { result: { status: string; reason?: string } };
    expect(v.result.reason ?? '').not.toMatch(/Modden/);
  }, 60_000);
  it('4: bästa affär räknas i kronor oavsett valuta', () => {
    let w = createWorld(hs(2));
    const deal = (acc: string, cur: string) => {
      const c = w.companies.find((x) => x.status === 'listed' && x.currency === cur && x.price > 5)!;
      const cls = c.shareClasses.find((x) => x.listed)!.cls, qty = Math.max(1, Math.round(20_000 / (c.price * (w.macro.fx as unknown as Record<string, number>)[cur])));
      w = applyAction(w, { type: 'order', accountId: `${acc}-af`, companyId: c.id, cls, qty, actor: acc } as never).world;
      w = { ...w, companies: w.companies.map((x) => (x.id === c.id ? { ...x, price: x.price * (cur === 'EUR' ? 3 : 2) } : x)) };
      w = applyAction(w, { type: 'order', accountId: `${acc}-af`, companyId: c.id, cls, qty: -qty, actor: acc } as never).world;
    };
    deal('p', 'EUR'); deal('p2', 'ISK');
    expect(hotseatAwards(w)[1].winners).toEqual(['p']);
  });
  it('5: startlägets kursändring räknas inte som rörelse i index', () => {
    const all = Object.fromEntries(['verkstad', 'bank', 'lakemedel', 'olja'].map((s) => [s, { price: 0.3 }]));
    const w = stepDay(play(sc({ start: { sectors: all } })));
    expect(Math.abs(w.indexHistory.at(-1)! / w.scenarioState!.indexStart - 1)).toBeLessThan(0.1);
  });
  it('6: kontroll genom ett eget bolag räknas som mål och som makt', () => {
    let w = play(sc({ goal: { kind: 'kontroll', companyId: 'mod-orust-varv' } }));
    const mid = w.companies.find((c) => c.status === 'listed' && c.id !== 'mod-orust-varv')!.id;
    const before = controlledMarketCapShare(w, 'p');
    w = { ...w, companies: w.companies.map((c) => (c.id === mid ? { ...c, status: 'delisted' as const, controllerId: 'p' } : c.id === 'mod-orust-varv' ? { ...c, status: 'delisted' as const, controllerId: `company:${mid}` } : c)) };
    expect(before).toBe(0);
    const direct = controlledMarketCapShare({ ...w, companies: w.companies.map((c) => (c.id === 'mod-orust-varv' ? { ...c, controllerId: null } : c)) }, 'p');
    expect(controlledMarketCapShare(w, 'p')).toBeGreaterThan(direct);
  });
  it('11: namn räknas upp på svenska', () => expect([joinNames(['Ada']), joinNames(['Ada', 'Bo']), joinNames(['Ada', 'Bo', 'Cia'])]).toEqual(['Ada', 'Ada och Bo', 'Ada, Bo och Cia']));
  it('12: egna nyheter finns kvar till nästa tur', () => {
    const w0 = { ...createWorld(hs(2)), day: 63 };
    const news = [{ day: 2, title: 'Bara till Bo', body: '', tone: 'regel' as const, to: 'p2' }, ...Array.from({ length: 300 }, (_, i) => ({ day: 3, title: `n${i}`, body: '', tone: 'neutral' as const }))];
    expect(buildView({ ...w0, news }, 0, null, 'p2').news.some((n) => n.title === 'Bara till Bo')).toBe(true);
    expect(buildView({ ...w0, news }, 0, null, 'p').news.some((n) => n.title === 'Bara till Bo')).toBe(false);
  });
  it('17: en trasig turordning i en sparfil avvisas', () => {
    const w = JSON.parse(JSON.stringify(createWorld(hs(2)))) as World;
    expect(validateWorld(w).hotseat!.active).toBe('p');
    expect(() => validateWorld({ ...w, hotseat: { active: 'x', round: 0 } })).toThrow(/turordningen/);
    expect(() => validateWorld({ ...w, config: { ...w.config, hotseat: { ...w.config.hotseat!, turnDays: -1 } } })).toThrow(/turordningen/);
    expect(() => validateWorld({ ...w, hotseat: undefined })).toThrow(/turordningen/);
  });
  it('18–20: mål som redan är nådda, saknade bolag och tomma effekter avvisas', () => {
    const errs = (m: unknown) => { const v = validateMod(m); return 'errors' in v ? v.errors.join() : ''; };
    expect(errs(sc({ goal: { kind: 'formogenhet', valueSEK: 1e8 } }))).toMatch(/högre än startCapitalSEK/);
    for (const effect of [{ gdp: 0 }, { commodity: {} }]) expect(errs({ ...raw, events: [{ ...raw.events[0], scope: 'makro', effect }] })).toMatch(/ändra något/);
    const step = sc({ steps: [{ day: 5, title: 'x', body: 'y', tone: 'neutral', effect: { companies: { 'se-atco': { price: 0.9 } } } }] });
    if (!errs(step)) expect(start({ scenario: true, mod: { name: '', hash: '', only: true } }, step).out[0]).toMatchObject({ t: 'error' });
  });
  it('26: inga val i kampanjen eller i ett scenario', () => {
    const day = nextElection('FI', 0);
    const w = createWorld({ ...base, eventFrequency: 1, campaign: { chapter: 'itbubblan' } });
    expect(stepElections({ ...w, day })).toEqual({ ...w, day });
    expect(buildView({ ...w, day: day - 3 }, 0).mapEvents).toEqual([]);
  });
});
