/**
 * Spelrum för flerspelare: en gemensam värld, en hemlig nyckel per spelare och en lärarnyckel.
 * Rummet sätter aktören från nyckeln, så en klient kan aldrig handla i någon annans namn.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { handleMessage, initialState, buildView, dateLabel, leaderboard, type EngineState, type FromWorker, type LeaderRow, type Speed, type WorldView } from '../worker/protocol';
import { addHuman, createWorld, type HumanSeat } from '../engine/world';
import type { CompanySeed, GameConfig, World } from '../engine/types';
import { ALL_COMPANIES } from '../data/companies';

/** Rumskodens tecken: inga 0/O, 1/I/L som förväxlas när koden skrivs av från tavlan. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS = 40;
/** Spärrar per elevdator (den egna datorn är undantagen, så att läraren kan prova med flera flikar). */
export const SEATS_PER_ADDRESS = 3;
export const JOINS_PER_MINUTE = 5;
/** Högst så här många samtidiga anslutningar per nyckel; den äldsta stängs. */
export const STREAMS_PER_KEY = 2;
const SPEEDS = new Set([0, 1, 5, 20]);
const MAX_TICK_DAYS = 63;

/** Adressen är den egna datorn (lärarnyckeln gäller bara där). */
export function isLoopback(addr: string | undefined): boolean {
  if (!addr) return false;
  const a = addr.startsWith('::ffff:') ? addr.slice(7) : addr;
  return a === '::1' || a.startsWith('127.');
}
/** Avrundar flyttal till tio värdesiffror: mindre att skicka, ingen synlig skillnad. */
export const compactJson = (o: unknown) => JSON.stringify(o, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) && Number.isFinite(v) ? Number(v.toPrecision(10)) : v));
export const RATE_PER_SECOND = 20;
export const MAX_MESSAGE_BYTES = 64 * 1024;
export const TICK_MS = 250;
/** Varje klient får högst en ögonblicksbild per sekund. */
export const FLUSH_MS = 1000;

const HOST_ONLY = new Set(['new', 'load', 'speed', 'skipQuarter', 'tick', 'continue', 'getWorld', 'kick', 'lock']);
/** Interna eller enspelarmeddelanden som aldrig tas emot från nätet. */
const NEVER = new Set(['subtick', 'result', 'verify']);
const COLORS = ['#f6ad55', '#63b3ed', '#68d391', '#f687b3', '#b794f4', '#4fd1c5', '#fc8181', '#f6e05e', '#90cdf4', '#9ae6b4', '#fbb6ce', '#d6bcfa'];

export interface RoomPlayer { id: string; name: string; color: string; online: boolean }
export interface RoomInfo { t: 'room'; code: string; players: RoomPlayer[]; speed: Speed; day: number; dateLabel: string; status: string; started: boolean; locked: boolean; leaderboard?: LeaderRow[]; error?: string }
type Out = FromWorker | RoomInfo | { t: 'kicked' };
interface Seat extends HumanSeat { key: string; kicked: boolean; chainFor: string | null; addr?: string }
/** En anslutning. `json` är meddelandet färdigserialiserat (en gång per spelare, inte per anslutning). */
interface Client { send: (o: Out, json?: string) => void; close: () => void }
export type HandleResult = { status: number; error?: string };

const newKey = () => randomBytes(16).toString('hex');
const cleanName = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 30);

export class Room {
  readonly code: string;
  readonly hostKey = newKey();
  private state: EngineState;
  private readonly seats = new Map<string, Seat>();
  private readonly clients = new Map<string, Set<Client>>();
  private readonly hits = new Map<string, number[]>();
  private readonly joinHits = new Map<string, number[]>();
  private readonly banned = new Set<string>();
  private locked = false;
  private lastError: string | undefined;
  private nextSeat = 1;
  private version = 0;
  private flushed = -1;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private readonly flushTimer: ReturnType<typeof setInterval>;
  private readonly now: () => number;
  private readonly maxPlayers: number;
  private readonly tickMs: number;

  constructor(opts: { now?: () => number; seeds?: CompanySeed[]; maxPlayers?: number; tickMs?: number; flushMs?: number } = {}) {
    this.code = Array.from({ length: 6 }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');
    this.state = initialState(opts.seeds ?? ALL_COMPANIES);
    this.now = opts.now ?? Date.now;
    this.maxPlayers = opts.maxPlayers ?? MAX_PLAYERS;
    this.tickMs = opts.tickMs ?? TICK_MS;
    this.flushTimer = setInterval(() => this.flush(), opts.flushMs ?? FLUSH_MS);
    this.flushTimer.unref?.();
  }

  get world() { return this.state.world; }
  get speed() { return this.state.speed; }

  players(): RoomPlayer[] {
    return [...this.seats.values()].filter((s) => !s.kicked).map((s) => ({ id: s.id, name: s.name, color: s.color, online: (this.clients.get(s.key)?.size ?? 0) > 0 }));
  }

  /** En elev ansluter med rumskod och namn. `addr` är elevdatorns adress (spärrar per dator). */
  join(code: string, name: string, addr?: string): { playerId: string; key: string } | { error: string; status: number } {
    const limited = !!addr && !isLoopback(addr);
    if (limited) {
      const t = this.now();
      const recent = (this.joinHits.get(addr!) ?? []).filter((x) => t - x < 60_000);
      if (recent.length >= JOINS_PER_MINUTE) { this.joinHits.set(addr!, recent); return { error: 'För många försök. Vänta en minut.', status: 429 }; }
      this.joinHits.set(addr!, [...recent, t]);
      if (this.banned.has(addr!)) return { error: 'Läraren har tagit bort dig från spelrummet.', status: 403 };
    }
    if (String(code ?? '').trim().toUpperCase() !== this.code) return { error: 'Fel rumskod.', status: 403 };
    if (this.locked) return { error: 'Läraren har låst rummet.', status: 423 };
    const n = cleanName(name);
    if (!n) return { error: 'Skriv ditt namn.', status: 400 };
    if (this.players().length >= this.maxPlayers) return { error: `Rummet är fullt (högst ${this.maxPlayers} spelare).`, status: 409 };
    if (limited && [...this.seats.values()].filter((s) => !s.kicked && s.addr === addr).length >= SEATS_PER_ADDRESS) return { error: `Högst ${SEATS_PER_ADDRESS} spelare per dator.`, status: 429 };
    const id = `e${this.nextSeat++}`;
    const seat: Seat = { id, name: n, color: COLORS[(this.nextSeat - 2) % COLORS.length], key: newKey(), kicked: false, chainFor: null, ...(addr ? { addr } : {}) };
    this.seats.set(seat.key, seat);
    if (this.state.world) this.state = { ...this.state, world: addHuman(this.state.world, seat) };
    this.changed();
    return { playerId: id, key: seat.key };
  }

  /** Läraren tar bort en spelare: nyckeln slutar gälla och anslutningen stängs. Spelaren finns kvar i världen. */
  kick(playerId: string) {
    for (const s of this.seats.values()) {
      if (s.id !== playerId || s.kicked) continue;
      s.kicked = true;
      // Elevens dator kan inte ansluta igen (utom den egna datorn, där läraren provar).
      if (s.addr && !isLoopback(s.addr)) this.banned.add(s.addr);
      for (const c of this.clients.get(s.key) ?? []) { c.send({ t: 'kicked' }, '{"t":"kicked"}'); c.close(); }
      this.clients.delete(s.key);
    }
    this.changed();
  }

  /** Tar emot ett meddelande från en nyckel. Fel som motorn ger skickas också till spelarens anslutningar. */
  handle(key: string | undefined, msg0: unknown, bytes = 0): HandleResult {
    const host = !!key && key === this.hostKey;
    const seat = key && !host ? this.seats.get(key) : undefined;
    if (!host && (!seat || seat.kicked)) return { status: 401, error: 'Okänd eller saknad nyckel.' };
    const k = key!;
    const t = this.now();
    const recent = (this.hits.get(k) ?? []).filter((x) => t - x < 1000);
    if (recent.length >= RATE_PER_SECOND) { this.hits.set(k, recent); return { status: 429, error: 'För många meddelanden. Vänta en sekund.' }; }
    this.hits.set(k, [...recent, t]);
    if (bytes > MAX_MESSAGE_BYTES) return { status: 413, error: 'Meddelandet är för stort.' };
    if (!msg0 || typeof msg0 !== 'object' || typeof (msg0 as { t?: unknown }).t !== 'string') return { status: 400, error: 'Okänt meddelande.' };
    const msg = msg0 as { t: string } & Record<string, unknown>;
    if (NEVER.has(msg.t)) return { status: 403, error: 'Meddelandet tas inte emot i ett spelrum.' };
    if (HOST_ONLY.has(msg.t) && !host) return { status: 403, error: 'Värden styr tiden och spelet.' };
    if (host) return this.hostMessage(msg);
    return this.playerMessage(seat!, msg);
  }

  private hostMessage(msg0: { t: string } & Record<string, unknown>): HandleResult {
    let msg = msg0;
    if (msg.t === 'lock') { this.locked = !!msg.locked; this.changed(); return { status: 202 }; }
    if (msg.t === 'speed' && !SPEEDS.has(Number(msg.daysPerMinute))) return { status: 400, error: 'Okänd hastighet.' };
    if (msg.t === 'tick') msg = { t: 'tick', days: Math.max(0, Math.min(MAX_TICK_DAYS, Math.floor(Number(msg.days)) || 0)) };
    if (msg.t === 'kick') {
      if (![...this.seats.values()].some((s) => s.id === msg.playerId && !s.kicked)) return { status: 404, error: 'Spelaren finns inte.' };
      this.kick(String(msg.playerId));
      return { status: 202 };
    }
    if (msg.t === 'new') {
      const cfg = msg.cfg as GameConfig | undefined;
      if (!cfg || typeof cfg !== 'object') return { status: 400, error: 'Inställningar saknas.' };
      const seats = [...this.seats.values()].filter((s) => !s.kicked);
      if (!seats.length) return { status: 409, error: 'Vänta tills minst en elev har anslutit.' };
      try {
        const world = createWorld({ ...cfg, mode: 'sandlåda', goal: undefined, room: true, classroom: undefined, mod: undefined, saver: undefined, campaign: undefined, hotseat: undefined, scenario: undefined, playerName: 'Spelrum' }, this.state.seeds, seats.map(({ id, name, color }) => ({ id, name, color })));
        this.state = { ...this.state, world, speed: 0 };
      } catch (e) { return { status: 422, error: `Spelet kunde inte startas: ${e instanceof Error ? e.message : String(e)}` }; }
      this.lastError = undefined;
      this.schedule();
      this.changed();
      return { status: 202 };
    }
    if (!['speed', 'skipQuarter', 'tick', 'continue', 'getWorld', 'load', 'chain', 'company'].includes(msg.t)) return { status: 403, error: 'Läraren är inte en spelare i rummet.' };
    if (msg.t !== 'load' && !this.state.world) return { status: 409, error: 'Starta spelet först.' };
    const r = handleMessage(this.state, msg as never, undefined, { snapshots: false });
    const err = r.out.find((o) => o.t === 'error');
    if (err && err.t === 'error') return { status: 422, error: err.message };
    this.state = r.state;
    if (msg.t === 'load' && this.state.world) {
      // En sparad värld blir ett spelrum, och anslutna elever som saknas får konton. Sparläge och kampanj gäller bara en spelare.
      let w: World = { ...this.state.world, hotseat: undefined, config: { ...this.state.world.config, room: true, mode: 'sandlåda' as const, saver: undefined, campaign: undefined, hotseat: undefined, scenario: undefined } };
      for (const s of this.seats.values()) if (!s.kicked) w = addHuman(w, s);
      this.state = { ...this.state, world: w, speed: 0 };
    }
    for (const o of r.out) if (o.t === 'world' || o.t === 'companyDetail') this.sendTo(this.hostKey, o);
    this.schedule();
    this.changed();
    return { status: 202 };
  }

  private playerMessage(seat: Seat, msg: { t: string } & Record<string, unknown>): HandleResult {
    if (msg.t === 'chain') {
      seat.chainFor = typeof msg.underlying === 'string' ? msg.underlying.slice(0, 40) : null;
      // Nästa ögonblicksbild (inom en sekund) innehåller optionskedjan.
      this.changed();
      return { status: 202 };
    }
    if (!this.state.world) return { status: 409, error: 'Läraren har inte startat spelet än.' };
    if (msg.t === 'company') {
      const r = handleMessage(this.state, { t: 'company', id: String(msg.id ?? '') }, seat.id, { snapshots: false });
      for (const o of r.out) this.sendTo(seat.key, o);
      return { status: 202 };
    }
    if (msg.t !== 'action' || !msg.a || typeof msg.a !== 'object') return { status: 400, error: 'Okänt meddelande.' };
    // Aktören kommer alltid från nyckeln, aldrig från klienten.
    const r = handleMessage(this.state, { t: 'action', a: msg.a as never }, seat.id, { snapshots: false });
    const err = r.out.find((o) => o.t === 'error');
    if (err && err.t === 'error') { this.sendTo(seat.key, err); return { status: 422, error: err.message }; }
    this.state = r.state;
    this.changed();
    return { status: 202 };
  }

  /** En anslutning (SSE) för en nyckel. Returnerar null för en okänd eller borttagen nyckel. */
  subscribe(key: string | undefined, send: (o: Out, json?: string) => void, close: () => void): (() => void) | null {
    const host = !!key && key === this.hostKey;
    const seat = key && !host ? this.seats.get(key) : undefined;
    if (!host && (!seat || seat.kicked)) return null;
    const c: Client = { send, close };
    const set = this.clients.get(key!) ?? new Set<Client>();
    // Högst två anslutningar per nyckel: den äldsta stängs.
    while (set.size >= STREAMS_PER_KEY) { const oldest = set.values().next().value!; set.delete(oldest); oldest.close(); }
    set.add(c);
    this.clients.set(key!, set);
    try {
      if (host) { const i = this.info(); send(i, compactJson(i)); } else this.sendView(seat!, c);
    } catch (e) { this.fail(e); }
    this.changed();
    return () => { set.delete(c); this.changed(); };
  }

  /** Ögonblicksbilden för en spelare (null för okänd nyckel eller innan spelet startat). */
  viewFor(key: string): WorldView | null {
    const seat = this.seats.get(key);
    if (!seat || seat.kicked || !this.state.world) return null;
    return buildView(this.state.world, this.state.speed, seat.chainFor, seat.id, { isHost: false, online: this.onlineMap() });
  }

  /** Rummets läge för läraren. */
  info(): RoomInfo {
    const w = this.state.world;
    const active = new Set(this.players().map((p) => p.id));
    return {
      t: 'room', code: this.code, players: this.players(), speed: this.state.speed, day: w?.day ?? 0, dateLabel: w ? dateLabel(w.day) : '', status: w?.status ?? 'väntar', started: !!w, locked: this.locked,
      ...(this.lastError ? { error: this.lastError } : {}),
      // Borttagna spelare finns kvar i världen men inte i topplistan.
      leaderboard: w ? leaderboard(w, this.onlineMap()).filter((r) => active.has(r.id)) : [],
    };
  }

  stop() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    clearInterval(this.flushTimer);
    for (const set of this.clients.values()) for (const c of set) c.close();
    this.clients.clear();
  }

  private onlineMap() { return Object.fromEntries(this.players().map((p) => [p.id, p.online])); }
  private changed() { this.version++; }
  /** Serialiserar en gång och skickar till alla spelarens anslutningar. */
  private sendTo(key: string, o: Out) {
    const set = this.clients.get(key);
    if (!set?.size) return;
    const json = compactJson(o);
    for (const c of set) c.send(o, json);
  }
  private sendView(seat: Seat, only?: Client) {
    const v = this.viewFor(seat.key);
    const o: Out = v ? { t: 'snapshot', view: v } : this.info();
    if (only) only.send(o, compactJson(o)); else this.sendTo(seat.key, o);
  }
  /** Ett fel i motorn eller vyerna får aldrig stoppa servern: spelet pausas och läraren får veta. */
  private fail(e: unknown) {
    this.lastError = `Ett fel uppstod i simuleringen och spelet pausades: ${e instanceof Error ? e.message : String(e)}`;
    this.state = { ...this.state, speed: 0 };
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    this.changed();
  }

  /** Skickar nya ögonblicksbilder, byggda för varje spelare, högst en gång per FLUSH_MS. */
  private flush() {
    if (this.flushed === this.version) return;
    this.flushed = this.version;
    try {
      for (const s of this.seats.values()) if (!s.kicked && this.clients.get(s.key)?.size) this.sendView(s);
      this.sendTo(this.hostKey, this.info());
    } catch (e) { this.fail(e); }
  }

  private schedule() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    if (this.state.speed > 0 && this.state.world) {
      this.tickTimer = setInterval(() => {
        const r = handleMessage(this.state, { t: 'subtick', dt: this.tickMs }, undefined, { snapshots: false });
        const err = r.out.find((o) => o.t === 'error');
        if (err && err.t === 'error') { this.fail(new Error(err.message)); return; }
        this.state = r.state;
        this.changed();
        if (this.state.speed === 0) this.schedule();
      }, this.tickMs);
      this.tickTimer.unref?.();
    }
  }
}
