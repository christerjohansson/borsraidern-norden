import { openDB, type IDBPDatabase } from 'idb';
import type { World } from '../engine/types';

const DB = 'borsraidern';
const STORE = 'saves';
let dbp: Promise<IDBPDatabase> | null = null;
const db = () => (dbp ??= openDB(DB, 1, { upgrade(d) { d.createObjectStore(STORE); } }));

export interface SaveInfo { slot: string; savedAt: string; day: number; mode: string; playerName: string }

export async function saveWorld(slot: string, w: World): Promise<void> {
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
    out.push({ slot: k, savedAt: r.savedAt, day: r.world.day, mode: r.world.config.mode, playerName: r.world.config.playerName });
  }
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function deleteSave(slot: string): Promise<void> {
  await (await db()).delete(STORE, slot);
}

export function exportWorld(w: World): Blob {
  return new Blob([JSON.stringify(w)], { type: 'application/json' });
}

function validate(x: unknown): World {
  const w = x as World;
  const bad = (why: string) => new Error(`Sparfilen kunde inte läsas: ${why}`);
  if (!w || typeof w !== 'object') throw bad('filen innehåller inget spel.');
  if (w.version !== 1) throw bad(`versionen (${String(w.version)}) stöds inte av den här versionen av spelet.`);
  for (const f of ['day', 'config', 'macro', 'companies', 'accounts', 'players', 'offers', 'news', 'rngState'] as const)
    if (!(f in w)) throw bad(`fältet "${f}" saknas.`);
  if (!Array.isArray(w.companies) || !w.companies.length) throw bad('inga bolag i sparfilen.');
  return w;
}

export async function importWorld(file: Blob): Promise<World> {
  let parsed: unknown;
  try { parsed = JSON.parse(await file.text()); } catch { throw new Error('Sparfilen kunde inte läsas: filen är inte giltig JSON.'); }
  return validate(parsed);
}
