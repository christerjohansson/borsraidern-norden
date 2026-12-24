import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { saveWorld, loadWorld, listSaves, exportWorld, importWorld } from '../../src/save/saves';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';

const w = createWorld({ mode: 'spel', goal: 'rikast10ar', seed: 1, startCapitalSEK: 1e7, aiCount: 1, aiDifficulty: 'lätt', eventFrequency: 1, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 10));

describe('sparning', () => {
  it('sparar och laddar identisk värld', async () => {
    await saveWorld('slot1', w);
    expect(JSON.stringify(await loadWorld('slot1'))).toBe(JSON.stringify(w));
  });
  it('listar flera sparplatser', async () => {
    await saveWorld('slot2', w);
    await saveWorld('slot3', { ...w, day: 5 });
    const list = await listSaves();
    expect(list.map((s) => s.slot)).toEqual(expect.arrayContaining(['slot1', 'slot2', 'slot3']));
    expect(list.find((s) => s.slot === 'slot3')!.day).toBe(5);
  });
  it('export/import ger samma värld', async () => {
    const blob = exportWorld(w);
    expect(JSON.stringify(await importWorld(blob))).toBe(JSON.stringify(w));
  });
  it('korrupt fil ger tydligt fel och rör inte befintliga sparningar', async () => {
    await expect(importWorld(new Blob(['{inte json'], { type: 'application/json' }))).rejects.toThrow(/Sparfilen kunde inte läsas/);
    await expect(importWorld(new Blob([JSON.stringify({ ...w, version: 0 })]))).rejects.toThrow(/Sparfilen kunde inte läsas/);
    await expect(importWorld(new Blob([JSON.stringify({ version: 1 })]))).rejects.toThrow(/Sparfilen kunde inte läsas/);
    expect((await listSaves()).length).toBeGreaterThanOrEqual(3);
  });
});

describe('djupare validering (#7)', () => {
  it('ofullständig men giltig JSON ger svenskt fel', async () => {
    const { pendingMandatory, ...noPending } = w;
    await expect(importWorld(new Blob([JSON.stringify(noPending)]))).rejects.toThrow(/Sparfilen kunde inte läsas/);
    const badCompany = { ...w, companies: [{ id: 'x' }] };
    await expect(importWorld(new Blob([JSON.stringify(badCompany)]))).rejects.toThrow(/Sparfilen kunde inte läsas/);
  });
});
