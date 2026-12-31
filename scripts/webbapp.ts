/** Vite-tillägg: skriver sw.js med listan över alla byggda filer, så att spelet fungerar utan internet. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
}

/** Service workern som text. Ren funktion, så att den går att testa. */
export function serviceWorker(list: string[], version: string): string {
  return `// Skapas av scripts/webbapp.ts vid bygget.
// Samma adress kan ha flera installationer i olika mappar, så mappen ingår i namnet.
const OWN = 'maktspelet-' + new URL(self.registration.scope).pathname + '|';
const CACHE = OWN + '${version}';
const FILES = ${JSON.stringify(['./', ...list])};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
// En ny version tar över när den gamla är stängd, så att filer från två versioner aldrig blandas.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(OWN) && k !== CACHE).map((k) => caches.delete(k))))));
const KNOWN = new Set(FILES.map((f) => new URL(f, self.registration.scope).href));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  url.search = ''; url.hash = '';
  // Spelrum, motorns server och andra adresser går alltid direkt till nätet.
  if (e.request.method !== 'GET' || !KNOWN.has(url.href)) return;
  const saved = () => caches.open(CACHE).then((c) => c.match(url.href));
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => saved().then((r) => r || Response.error())));
  else e.respondWith(caches.match(url.href).then((r) => r || fetch(e.request)));
});
`;
}

export function webbapp(): Plugin {
  let out = 'dist';
  return {
    name: 'maktspelet-webbapp', apply: (_c, env) => env.command === 'build' && !env.isSsrBuild,
    configResolved(c) { out = c.build.outDir; },
    closeBundle() {
      const all = files(out).filter((f) => !f.endsWith('.map') && !f.endsWith('sw.js')).sort();
      const h = createHash('sha256');
      for (const f of all) h.update(relative(out, f)).update(readFileSync(f));
      writeFileSync(join(out, 'sw.js'), serviceWorker(all.map((f) => relative(out, f).split(sep).join('/')), h.digest('hex').slice(0, 12)));
    },
  };
}
