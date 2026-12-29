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
export const RATE_PER_SECOND = 20;
export const MAX_MESSAGE_BYTES = 64 * 1024;
export const TICK_MS = 250;
/** Varje klient får högst en ögonblicksbild per sekund. */
export const FLUSH_MS = 1000;

const HOST_ONLY = new Set(['new', 'load', 'speed', 'skipQuarter', 'tick', 'continue', 'getWorld', 'kick']);
/** Interna eller enspelarmeddelanden som aldrig tas emot från nätet. */
const NEVER = new Set(['subtick', 'result', 'verify']);
const COLORS = ['#f6ad55', '#63b3ed', '#68d391', '#f687b3', '#b794f4', '#4fd1c5', '#fc8181', '#f6e05e', '#90cdf4', '#9ae6b4', '#fbb6ce', '#d6bcfa'];

export interface RoomPlayer { id: string; name: string; color: string; online: boolean }
export interface RoomInfo { t: 'room'; code: string; players: RoomPlayer[]; speed: Speed; day: number; dateLabel: string; status: string; started: boolean; leaderboard?: LeaderRow[] }
type Out = FromWorker | RoomInfo | { t: 'kicked' };
interface Seat extends HumanSeat { key: string; kicked: boolean; chainFor: string | null }
interface Client { send: (o: Out) => void; close: () => void }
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

  /** En elev ansluter med rumskod och namn. */
  join(code: string, name: string): { playerId: string; key: string } | { error: string; status: number } {
    if (String(code ?? '').trim().toUpperCase() !== this.code) return { error: 'Fel rumskod.', status: 403 };
    const n = cleanName(name);
    if (!n) return { error: 'Skriv ditt namn.', status: 400 };
    if (this.players().length >= this.maxPlayers) return { error: `Rummet är fullt (högst ${this.maxPlayers} spelare).`, status: 409 };
    const id = `e${this.nextSeat++}`;
    const seat: Seat = { id, name: n, color: COLORS[(this.nextSeat - 2) % COLORS.length], key: newKey(), kicked: false, chainFor: null };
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
      for (const c of this.clients.get(s.key) ?? []) { c.send({ t: 'kicked' }); c.close(); }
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

  private hostMessage(msg: { t: string } & Record<string, unknown>): HandleResult {
    if (msg.t === 'kick') {
      if (![...this.seats.values()].some((s) => s.id === msg.playerId && !s.kicked)) return { status: 404, error: 'Spelaren finns inte.' };
      this.kick(String(msg.playerId));
      return { status: 202 };
    }
    if (msg.t === 'new') {
      const cfg = msg.cfg as GameConfig | undefined;
      if (!cfg || typeof cfg !== 'object') return { status: 400, error: 'Inställningar saknas.' };
      const seats = [...this.seats.values()];
      try {
        const world = createWorld({ ...cfg, mode: 'sandlåda', goal: undefined, room: true, classroom: undefined, mod: undefined, playerName: 'Spelrum' }, this.state.seeds, seats.map(({ id, name, color }) => ({ id, name, color })));
        this.state = { ...this.state, world, speed: 0 };
      } catch (e) { return { status: 422, error: `Spelet kunde inte startas: ${e instanceof Error ? e.message : String(e)}` }; }
      this.schedule();
      this.changed();
      return { status: 202 };
    }
    if (!['speed', 'skipQuarter', 'tick', 'continue', 'getWorld', 'load', 'chain', 'company'].includes(msg.t)) return { status: 403, error: 'Läraren är inte en spelare i rummet.' };
    if (msg.t !== 'load' && !this.state.world) return { status: 409, error: 'Starta spelet först.' };
    const r = handleMessage(this.state, msg as never);
    const err = r.out.find((o) => o.t === 'error');
    if (err && err.t === 'error') return { status: 422, error: err.message };
    this.state = r.state;
    if (msg.t === 'load' && this.state.world) {
      // En sparad värld blir ett spelrum, och anslutna elever som saknas får konton.
      let w: World = { ...this.state.world, config: { ...this.state.world.config, room: true, mode: 'sandlåda' as const } };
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
      this.sendView(seat);
      return { status: 202 };
    }
    if (!this.state.world) return { status: 409, error: 'Läraren har inte startat spelet än.' };
    if (msg.t === 'company') {
      const r = handleMessage(this.state, { t: 'company', id: String(msg.id ?? '') });
      for (const o of r.out) this.sendTo(seat.key, o);
      return { status: 202 };
    }
    if (msg.t !== 'action' || !msg.a || typeof msg.a !== 'object') return { status: 400, error: 'Okänt meddelande.' };
    // Aktören kommer alltid från nyckeln, aldrig från klienten.
    const r = handleMessage(this.state, { t: 'action', a: msg.a as never }, seat.id);
    const err = r.out.find((o) => o.t === 'error');
    if (err && err.t === 'error') { this.sendTo(seat.key, err); return { status: 422, error: err.message }; }
    this.state = r.state;
    this.changed();
    return { status: 202 };
  }

  /** En anslutning (SSE) för en nyckel. Returnerar null för en okänd eller borttagen nyckel. */
  subscribe(key: string | undefined, send: (o: Out) => void, close: () => void): (() => void) | null {
    const host = !!key && key === this.hostKey;
    const seat = key && !host ? this.seats.get(key) : undefined;
    if (!host && (!seat || seat.kicked)) return null;
    const c: Client = { send, close };
    const set = this.clients.get(key!) ?? new Set<Client>();
    set.add(c);
    this.clients.set(key!, set);
    if (host) send(this.info()); else this.sendView(seat!, c);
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
      t: 'room', code: this.code, players: this.players(), speed: this.state.speed, day: w?.day ?? 0, dateLabel: w ? dateLabel(w.day) : '', status: w?.status ?? 'väntar', started: !!w,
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
  private sendTo(key: string, o: Out) { for (const c of this.clients.get(key) ?? []) c.send(o); }
  private sendView(seat: Seat, only?: Client) {
    const v = this.viewFor(seat.key);
    const o: Out = v ? { t: 'snapshot', view: v } : this.info();
    if (only) only.send(o); else this.sendTo(seat.key, o);
  }

  /** Skickar nya ögonblicksbilder, byggda för varje spelare, högst en gång per FLUSH_MS. */
  private flush() {
    if (this.flushed === this.version) return;
    this.flushed = this.version;
    for (const s of this.seats.values()) if (!s.kicked && this.clients.get(s.key)?.size) this.sendView(s);
    this.sendTo(this.hostKey, this.info());
  }

  private schedule() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    if (this.state.speed > 0 && this.state.world) {
      this.tickTimer = setInterval(() => {
        const r = handleMessage(this.state, { t: 'subtick', dt: this.tickMs });
        this.state = r.state;
        this.changed();
        if (this.state.speed === 0) this.schedule();
      }, this.tickMs);
      this.tickTimer.unref?.();
    }
  }
}
