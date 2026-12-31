import { openDB, type IDBPDatabase } from 'idb';
import type { GameConfig, World } from '../engine/types';
import { joinNames } from '../engine/hotseat';
import { validateWorld } from './validate';
import { keepStorage } from '../ui/webbapp';

const DB = 'maktspelet';
const STORE = 'saves';
let dbp: Promise<IDBPDatabase> | null = null;
const db = () => (dbp ??= openDB(DB, 1, { upgrade(d) { d.createObjectStore(STORE); } }));

export interface SaveInfo { slot: string; savedAt: string; day: number; mode: string; playerName: string }

const modeName = (c: GameConfig): string => (c.hotseat ? 'flera vid samma dator' : c.scenario ? 'scenario' : c.campaign ? 'kampanj' : c.saver ? 'sparläge' : c.mode);

export async function saveWorld(slot: string, w: World): Promise<void> {
  keepStorage();
  await (await db()).put(STORE, { savedAt: new Date().toISOString(), world: w }, slot);
}

export async function loadWorld(slot: string): Promise<World> {
  const rec = await (await db()).get(STORE, slot);
  if (!rec) throw new Error(`Det finns inget sparat spel på platsen "${slot}".`);
  return validate(rec.world);
}

export async function listSaves(): Promise<SaveInfo[]> {
  const d = await db();
  const keys = (await d.getAllKeys(STORE)) as string[];
  const out: SaveInfo[] = [];
  for (const k of keys) {
    const r = await d.get(STORE, k);
    try { out.push({ slot: k, savedAt: r.savedAt, day: r.world.day, mode: modeName(r.world.config), playerName: r.world.config.hotseat ? joinNames(r.world.config.hotseat.seats.map((s: { name: string }) => s.name)) : r.world.config.playerName }); }
    catch { out.push({ slot: k, savedAt: r?.savedAt ?? '', day: 0, mode: 'okänt (skadad)', playerName: '?' }); }
  }
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function deleteSave(slot: string): Promise<void> {
  await (await db()).delete(STORE, slot);
}

export function exportWorld(w: World): Blob {
  return new Blob([JSON.stringify(w)], { type: 'application/json' });
}

const validate = validateWorld;

export async function importWorld(file: Blob): Promise<World> {
  let parsed: unknown;
  try { parsed = JSON.parse(await file.text()); } catch { throw new Error('Sparfilen kunde inte läsas: filen är inte giltig JSON.'); }
  return validate(parsed);
}
