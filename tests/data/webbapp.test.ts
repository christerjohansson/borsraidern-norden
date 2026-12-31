import { describe, it, expect } from 'vitest';
import { runInNewContext } from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { serviceWorker } from '../../scripts/webbapp';
import { canRegister } from '../../src/ui/webbapp';

const SCOPE = 'https://exempel.se/spel/';
/** Kör service workern med en låtsad webbläsare. */
function run(files: string[], version: string, store: Map<string, Map<string, string>>, online: boolean) {
  const on: Record<string, (e: unknown) => void> = {};
  const abs = (u: string) => new URL(u, SCOPE).href;
  const cache = (n: string) => { const m = store.get(n) ?? new Map<string, string>(); store.set(n, m); return { addAll: async (rs: { url: string }[]) => { for (const r of rs) m.set(r.url, `${n}`); }, match: async (u: string) => m.get(u) }; };
  runInNewContext(serviceWorker(files, version), {
    URL, Set, Promise, JSON, Response: { error: () => 'fel' }, Request: class { url: string; constructor(u: string) { this.url = abs(u); } },
    fetch: async () => { if (!online) throw new Error('offline'); return 'nätet'; },
    caches: { open: async (n: string) => cache(n), keys: async () => [...store.keys()], delete: async (n: string) => store.delete(n), match: async (u: string) => [...store.values()].map((m) => m.get(u)).find(Boolean) },
    self: { registration: { scope: SCOPE }, addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; } },
  });
  const wait = async (t: string) => { let p: unknown; on[t]({ waitUntil: (x: unknown) => { p = x; } }); await p; };
  const get = async (u: string, mode = 'cors', method = 'GET') => { let r: unknown = 'orört'; on.fetch({ request: { url: abs(u), mode, method }, respondWith: (x: unknown) => { r = x; } }); return await r; };
  return { wait, get };
}

describe('webbappen', () => {
  it('startar och hämtar sina filer utan internet', async () => {
    const store = new Map();
    await run(['index.html', 'assets/a.js'], 'v1', store, true).wait('install');
    const off = run(['index.html', 'assets/a.js'], 'v1', store, false);
    expect(await off.get('./', 'navigate')).toBe('maktspelet-/spel/|v1');
    expect(await off.get('./?kod=1', 'navigate')).toBe('maktspelet-/spel/|v1');
    expect(await off.get('assets/a.js')).toBe('maktspelet-/spel/|v1');
  });
  it('med internet kommer sidan från nätet, och spelrummets anrop rörs aldrig', async () => {
    const sw = run(['index.html'], 'v1', new Map(), true);
    expect(await sw.get('./', 'navigate')).toBe('nätet');
    for (const u of ['msg', 'events?nyckel=1', 'anslut', 'https://annan.se/x.js']) expect(await sw.get(u)).toBe('orört');
    expect(await sw.get('./', 'cors', 'POST')).toBe('orört');
  });
  it('en ny version tar bort den gamla kopian men lämnar andra', async () => {
    const store = new Map([['maktspelet-/spel/|v1', new Map()], ['maktspelet-/spel/annan/|v1', new Map()], ['maktspelet-/|v1', new Map()], ['annat', new Map()]]);
    const sw = run(['index.html'], 'v2', store, true);
    await sw.wait('install'); await sw.wait('activate');
    expect([...store.keys()].sort()).toEqual(['annat', 'maktspelet-/spel/annan/|v1', 'maktspelet-/spel/|v2', 'maktspelet-/|v1'].sort());
  });
  it('registreras inte i Windows-programmet eller i ett spelrum', () => {
    const l = (protocol: string, hostname: string, pathname = '/') => canRegister({ protocol, hostname, pathname });
    expect(l('https:', 'spel.exempel.se')).toBe(true);
    expect(l('http:', 'localhost')).toBe(true);
    expect(l('http:', '127.0.0.1')).toBe(false);
    expect(l('http:', '192.168.0.5')).toBe(false);
    expect(l('https:', 'spel.exempel.se', '/anslut')).toBe(false);
    expect(l('file:', '')).toBe(false);
  });
  it('manifestets ikoner finns', () => {
    const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    for (const i of m.icons) expect(existsSync(`public/${i.src}`)).toBe(true);
  });
});
