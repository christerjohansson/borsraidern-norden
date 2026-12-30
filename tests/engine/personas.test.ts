import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PERSONAS, pickPersonas } from '../../src/data/personas';
import { createWorld } from '../../src/engine/world';
import type { GameConfig } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 3, startCapitalSEK: 1e6, aiCount: 4, aiDifficulty: 'normal', eventFrequency: 0, antitrust: false, playerName: 'Test' };
const ais = (w: ReturnType<typeof createWorld>) => w.players.filter((p) => p.ai).map((p) => p.ai!);

describe('tolv motspelare', () => {
  it('har tolv personer med unika id och en porträttprompt var', () => {
    const doc = readFileSync('docs/bildprompter.md', 'utf8');
    expect(PERSONAS).toHaveLength(12);
    expect(new Set(PERSONAS.map((p) => p.id)).size).toBe(12);
    for (const p of PERSONAS) {
      expect(doc, p.id).toContain(`### ${p.id} `);
      expect(p.risk).toBeGreaterThanOrEqual(0); expect(p.risk).toBeLessThanOrEqual(1);
      expect(p.ethics).toBeGreaterThanOrEqual(-1); expect(p.ethics).toBeLessThanOrEqual(1);
      expect(p.quote.length).toBeLessThanOrEqual(140);
    }
  });

  it('utan val blir de fyra klassiska motspelarna först', () => {
    expect(ais(createWorld(cfg)).map((a) => a.name)).toEqual(['Baronessan von Börs', 'Värdekapital Norrsken', 'Sixten Spekulant', 'Industrigruppen Fjällhöjd']);
  });

  it('valda personer kommer med i vald ordning, med personlighet och tomt minne', () => {
    const w = createWorld({ ...cfg, aiCount: 3, personas: ['person-dahl', 'person-kjaer', 'person-virtanen'] });
    const a = ais(w);
    expect(a.map((x) => x.personaId)).toEqual(['person-dahl', 'person-kjaer', 'person-virtanen']);
    expect(a.map((x) => x.style)).toEqual(['blankare', 'aktivist', 'pensionsförvaltare']);
    expect(a[0].home).toBe('NO');
    expect(a[0].grudge).toEqual({});
    expect(w.players.find((p) => p.id === 'ai1')!.name).toBe('Ragnhild Dahl');
  });

  it('upp till sex motspelare', () => {
    expect(ais(createWorld({ ...cfg, aiCount: 6 }))).toHaveLength(6);
  });

  it('dragningen är deterministisk, ger unika personer och skiljer sig mellan frön', () => {
    expect(pickPersonas(7, 5)).toEqual(pickPersonas(7, 5));
    expect(new Set(pickPersonas(7, 5)).size).toBe(5);
    const many = new Set(Array.from({ length: 10 }, (_, i) => pickPersonas(i, 4).join()));
    expect(many.size).toBeGreaterThan(5);
  });
});
