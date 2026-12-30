/** Kampanjens framsteg sparas i webbläsaren. */
import type { GameConfig } from '../engine/types';
import { pickPersonas } from '../data/personas';

const KEY = 'maktspelet-kampanj';
export function passedChapters(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
export function markPassed(id: string): void {
  try { const p = passedChapters(); if (!p.includes(id)) localStorage.setItem(KEY, JSON.stringify([...p, id])); } catch { /* lagring kan saknas */ }
}
/** Ett kapitel: 10 Mkr i startkapital, tre motspelare och alla regler påslagna. */
export const chapterConfig = (chapter: string, playerName: string, seed = Math.floor(Math.random() * 1e6)): GameConfig => ({
  mode: 'sandlåda', seed, startCapitalSEK: 10_000_000, aiCount: 3, personas: pickPersonas(seed, 3), aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: playerName || 'Du', campaign: { chapter },
});
