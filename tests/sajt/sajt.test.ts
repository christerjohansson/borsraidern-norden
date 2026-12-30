import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RULES } from '../../src/data/rules';
import { APP_NAME, SLOGAN } from '../../src/brand';
// @ts-expect-error – ren JavaScript-modul för webbsidan
import { GRANSER, utfall } from '../../site/regler.js';

const html = readFileSync('site/index.html', 'utf8');

describe('webbsidans regelreglage', () => {
  it('använder samma gränser som spelet', () => {
    for (const land of ['SE', 'NO'] as const) {
      expect(GRANSER[land].flagga).toEqual(RULES[land].flagThresholds);
      expect(GRANSER[land].budplikt).toEqual(RULES[land].mandatoryBidThresholds);
      expect(GRANSER[land].inlosen).toBe(RULES[land].squeezeOutThreshold);
    }
  });
  it('under första flaggningsgränsen händer ingenting', () => {
    expect(utfall('SE', 0.04)).toEqual({ flaggat: null, budplikt: false, inlosen: false });
  });
  it('visar den senast passerade flaggningsgränsen', () => {
    expect(utfall('SE', 0.12).flaggat).toBe(0.1);
  });
  it('budplikt vid 30 % i Sverige men först vid en tredjedel i Norge', () => {
    expect(utfall('SE', 0.31).budplikt).toBe(true);
    expect(utfall('NO', 0.31).budplikt).toBe(false);
    expect(utfall('NO', 0.34).budplikt).toBe(true);
  });
  it('tvångsinlösen först över 90 %', () => {
    expect(utfall('SE', 0.9).inlosen).toBe(false);
    expect(utfall('SE', 0.91).inlosen).toBe(true);
  });
});

describe('webbsidan', () => {
  it('har spelets namn och slogan', () => {
    expect(html).toContain(`<title>${APP_NAME}`);
    expect(html).toContain(SLOGAN);
    expect(html).toMatch(/<html lang="sv"/);
  });
  it('alla bilder finns bland skärmbilderna', () => {
    const srcs = [...html.matchAll(/src="bilder\/([^"]+)"/g)].map((m) => m[1]);
    expect(srcs.length).toBeGreaterThan(5);
    for (const s of srcs) expect(existsSync(join('docs/images', s)), s).toBe(true);
  });
  it('alla bilder har alt-text', () => {
    for (const m of html.matchAll(/<img\b[^>]*>/g)) expect(m[0]).toMatch(/alt="[^"]+"/);
  });
  it('lokala filer som sidan länkar till finns', () => {
    const refs = [...html.matchAll(/(?:href|src)="(?!https?:|#|bilder\/|spela\/|mailto:)([^"]+)"/g)].map((m) => m[1]);
    for (const r of refs) expect(existsSync(join('site', r)), r).toBe(true);
  });
  it('spelet går att öppna direkt från sidan', () => {
    expect(html).toContain('href="spela/"');
  });
  it('nedladdningen pekar på senaste releasen', () => {
    expect(html).toContain('https://github.com/christerjohansson/maktspelet/releases/latest');
  });
});
