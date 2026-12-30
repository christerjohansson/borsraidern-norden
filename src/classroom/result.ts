import { processGrade } from '../engine/grade';
/** Resultatfiler från klassrumsspel och verifiering genom omspelning. */
import type { CompanySeed, LogEntry, World } from '../engine/types';
import { TRADING_DAYS_PER_YEAR } from '../engine/types';
import { learningOf } from '../engine/humans';
import { netWorthSEK } from '../engine/world';
import { returnsVsIndex } from '../engine/learning';
import { ALL_COMPANIES } from '../data/companies';
import { validateMod, modHash, type ModFile } from '../mods/schema';
import { decodeCode, codeToConfig, normalizeCode } from './code';
import { replay, worldHash } from './replay';
import pkg from '../../package.json';

export const APP_VERSION: string = pkg.version;
export const MAX_LOG = 50_000;

export interface ResultFile {
  format: 'maktspelet-resultat';
  version: 1;
  app: string;
  code: string;
  player: string;
  finalDay: number;
  /** Klockslag när filen skapades (1 = efter stängning). */
  finalF?: number;
  claimed: { wealthSEK: number; hash: string };
  log: LogEntry[];
  mod?: ModFile;
}
export type VerifyStatus = 'verifierad' | 'avviker' | 'fel kod' | 'ogiltig';
export interface VerifyResult { status: VerifyStatus; player: string; wealthSEK: number; vsIndex: number; karma: number; heatStage: number; trades: number; /** v0.14: processbetyg 0–100 ur omspelningen, null utan innehav eller underlag. */ grade: number | null; reason?: string }

/** Resultatfil för ett pågående eller avslutat klassrumsspel. */
export function buildResult(w: World): ResultFile {
  if (!w.config.classroom) throw new Error('Spelet är inte ett klassrumsspel.');
  return {
    format: 'maktspelet-resultat', version: 1, app: APP_VERSION, code: w.config.classroom.code, player: w.config.playerName,
    finalDay: w.day, finalF: w.intraday?.f ?? 1, claimed: { wealthSEK: Math.round(netWorthSEK(w, 'p')), hash: worldHash(w) }, log: w.log ?? [],
    ...(w.modFile ? { mod: w.modFile } : {}),
  };
}

const validLog = (log: unknown): log is LogEntry[] =>
  Array.isArray(log) && log.length <= MAX_LOG && log.every((e) => e && typeof e === 'object'
    && Number.isInteger((e as LogEntry).day) && typeof (e as LogEntry).f === 'number' && (e as LogEntry).f >= 0 && (e as LogEntry).f <= 1
    && !!(e as LogEntry).a && typeof (e as LogEntry).a === 'object' && typeof (e as LogEntry).a.type === 'string');

/** Spelar om resultatfilen och jämför med elevens resultat. Nyckeltalen kommer alltid från omspelningen. */
export function verifyResult(r: ResultFile, expectedCode?: string, seeds: CompanySeed[] = ALL_COMPANIES, expectedModHash?: string): VerifyResult {
  const player = typeof r?.player === 'string' ? r.player.slice(0, 40) : '?';
  const out = (status: VerifyStatus, reason?: string, w?: World): VerifyResult => {
    const me = w?.players.find((p) => p.id === 'p');
    const ret = w ? returnsVsIndex(w) : { me: 0, index: 0 };
    return { status, player, wealthSEK: w ? Math.round(netWorthSEK(w, 'p')) : 0, vsIndex: ret.me - ret.index, karma: me?.karma ?? 0, heatStage: me?.heatStage ?? 0, trades: w ? learningOf(w, 'p').trades.length : 0, grade: w ? processGrade(w, 'p').total : null, ...(reason ? { reason } : {}) };
  };
  if (!r || r.format !== 'maktspelet-resultat' || r.version !== 1 || typeof r.code !== 'string' || !r.claimed) return out('ogiltig', 'Filen är inte en resultatfil från Maktspelet.');
  const p = decodeCode(r.code);
  if ('error' in p) return out('ogiltig', p.error);
  if (expectedCode && normalizeCode(expectedCode) !== normalizeCode(r.code)) return out('fel kod', 'Resultatet gäller en annan startkod.');
  if (!validLog(r.log)) return out('ogiltig', 'Loggen i filen är trasig.');
  if (!Number.isInteger(r.finalDay) || r.finalDay < 0 || r.finalDay > p.years * TRADING_DAYS_PER_YEAR) return out('ogiltig', 'Slutdagen ligger utanför spelets längd.');
  let mod: ModFile | undefined;
  if (p.modHash) {
    const v = r.mod ? validateMod(r.mod) : { errors: ['modden saknas'] };
    if ('errors' in v) return out('ogiltig', 'Modden i filen saknas eller är ogiltig.');
    if (!modHash(v.mod).startsWith(p.modHash)) return out('ogiltig', 'Modden i filen är inte den som startkoden gäller.');
    // Läraren jämför hela kontrollsumman; de tre tecknen i koden räcker inte mot en avsiktligt ändrad modd.
    if (expectedModHash && modHash(v.mod) !== expectedModHash.trim().toUpperCase()) return out('ogiltig', 'Modden i filen är inte lärarens modd.');
    mod = v.mod;
  }
  const cfg = codeToConfig(p, r.code, player);
  let w: World;
  const f = typeof r.finalF === 'number' && r.finalF >= 0 && r.finalF <= 1 ? r.finalF : 1;
  try { w = replay(cfg, seeds, mod, r.log, r.finalDay, f); } catch (e) { return out('avviker', e instanceof Error ? e.message : 'Omspelningen misslyckades.'); }
  const sameEnd = w.day === r.finalDay && Math.abs((w.intraday?.f ?? 1) - f) < 1e-12;
  const ok = sameEnd && worldHash(w) === r.claimed.hash && Math.round(netWorthSEK(w, 'p')) === r.claimed.wealthSEK;
  return out(ok ? 'verifierad' : 'avviker', ok ? undefined : 'Resultatet stämmer inte med omspelningen av elevens beslut.', w);
}
