import { describe, it, expect } from 'vitest';
import { gameDate } from '../../src/media/calendar';
import { pickIllustration, ILLUSTRATIONS, resolveIllustration, illustrationById } from '../../src/media/illustrations';
import { buildFrontPage, weatherFor } from '../../src/media/frontpage';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';
import { ALL_COMPANIES } from '../../src/data/companies';
import type { NewsItem } from '../../src/engine/types';

const n = (title: string, over: Partial<NewsItem> = {}): NewsItem => ({ day: 5, title, body: 'Text om händelsen.', tone: 'neutral', ...over });

describe('kalender', () => {
  it('börjar måndag 4 januari 2027 och hoppar över helger', () => {
    expect(gameDate(0)).toBe('måndag 4 januari 2027');
    expect(gameDate(4)).toBe('fredag 8 januari 2027');
    expect(gameDate(5)).toBe('måndag 11 januari 2027');
  });
});

describe('illustrationer', () => {
  it('väljer bild efter ämne', () => {
    expect(pickIllustration(n('Riksbanken höjer styrräntan')).id).toBe('centralbank');
    expect(pickIllustration(n('Ny VD i Volvo')).id).toBe('vd');
    expect(pickIllustration(n('Baronessan lägger bud på Orexo', { tone: 'regel' })).id).toBe('bud');
    expect(pickIllustration(n('Lågkonjunktur i Norden')).id).toBe('lagkonjunktur');
    expect(pickIllustration(n('Fraktraterna exploderar', { sector: 'sjofart' })).id).toBe('hamn');
    expect(pickIllustration(n('Oljepriset rusar')).id).toBe('olja');
  });
  it('visar reservbilden när bildfilen saknas', () => {
    const r = resolveIllustration(illustrationById('insider'));
    expect(r.id).toBe('teamet');
    expect(r.src).toBeTruthy();
    expect(resolveIllustration(illustrationById('olja')).id).toBe('olja');
  });
  it('har alla bilder ur bildprompterna, med foton för avsnitt A och B', () => {
    expect(ILLUSTRATIONS.length).toBe(94);
    expect(ILLUSTRATIONS.filter((i) => i.src).length).toBe(64);
  });
  const AB = ['borsgolv', 'fabrik', 'hamn', 'plattform', 'labb', 'stad', 'telekom', 'it', 'spel', 'detaljhandel', 'livsmedel', 'bygg', 'skog', 'forsvar', 'transport', 'media', 'energi', 'fordon', 'gruva', 'forsakring'];
  it('visar fotot för varje bild i avsnitt A och B, med en beskrivande alt-text', () => {
    for (const id of AB) {
      const r = resolveIllustration(illustrationById(id));
      expect(r.id, id).toBe(id);
      expect(r.kind, id).toBe('photo');
      expect(r.src, id).toBeTruthy();
      // Alt-texten beskriver vad bilden visar, inte bara rubriken.
      expect(r.alt.split(' ').length, id).toBeGreaterThanOrEqual(6);
    }
  });
  it('varje foto har en beskrivande alt-text', () => {
    for (const i of ILLUSTRATIONS.filter((x) => x.src && x.kind === 'photo')) expect(i.alt.split(' ').length, i.id).toBeGreaterThanOrEqual(6);
  });
  it('visar branschens egen bild i stället för reservbilden', () => {
    expect(resolveIllustration(pickIllustration(n('Priskrig på mobilabonnemang', { sector: 'telekom' }))).id).toBe('telekom');
    expect(resolveIllustration(pickIllustration(n('Laxpriset stiger'))).id).toBe('livsmedel');
    expect(resolveIllustration(pickIllustration(n('Kopparpriset faller', { sector: 'ravaror' }))).id).toBe('gruva');
  });
});

describe('förstasida', () => {
  const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 20));
  const news: NewsItem[] = [n('Lågkonjunktur i Norden', { tone: 'negativ', day: 9 }), n('Baronessan lägger bud på Atlas Copco', { tone: 'regel', day: 8, companyId: w.companies[0].id }), n('ISS vinner jätteorder', { tone: 'positiv', day: 7 }), n('Analytiker höjer Investor till köp', { day: 6 }), n('Priskrig inom mobiltelefoni', { day: 5 })];
  const view = { ...buildView({ ...w, news }, 0), news: [...news] };
  it('huvudnyheten är uppköpet och det finns tre spalter', () => {
    const fp = buildFrontPage(view);
    expect(fp.lead.headline).toMatch(/BUD PÅ ATLAS COPCO/);
    expect(fp.columns).toHaveLength(3);
    expect(fp.lead.body.length).toBeGreaterThanOrEqual(2);
    expect(fp.quote.length).toBeGreaterThan(10);
    expect(fp.masthead).toBe('Börsposten');
    expect(fp.market.length).toBeGreaterThan(0);
  });
  it('vädret följer sentimentet', () => {
    expect(weatherFor(0.6)).toMatch(/Soligt/);
    expect(weatherFor(-0.6)).toMatch(/Storm/);
  });
  it('fungerar utan nyheter', () => {
    const fp = buildFrontPage({ ...view, news: [] });
    expect(fp.lead.headline.length).toBeGreaterThan(5);
  });
});

import { galleryItems } from '../../src/media/frontpage';
describe('bildgalleri och prioritering', () => {
  const w = createWorld({ mode: 'sandlåda', seed: 1, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }, ALL_COMPANIES.slice(0, 20));
  const reports: NewsItem[] = Array.from({ length: 6 }, (_, i) => n(`Bolag ${i}: rapport under förväntan`, { tone: 'negativ', day: 20 - i, sector: 'fastighet' }));
  const view = { ...buildView({ ...w, news: [] }, 0), news: [...reports, n('ECB höjer styrräntan', { tone: 'negativ', day: 3 })] };
  it('kvartalsrapporter tar inte förstasidan när det finns större nyheter', () => {
    expect(buildFrontPage(view).lead.headline).toMatch(/ECB/);
  });
  it('galleriet har minst tre olika bilder och innehåller foton', () => {
    const g = galleryItems(view);
    expect(new Set(g.map((a) => a.image.id)).size).toBeGreaterThanOrEqual(3);
    expect(g.some((a) => a.image.kind === 'photo')).toBe(true);
  });
});
