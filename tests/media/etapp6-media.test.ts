import { describe, it, expect } from 'vitest';
import { CHAINS, startChain } from '../../src/engine/chains';
import { EVENT_TEMPLATES } from '../../src/engine/events';
import { ILLUSTRATIONS, illustrationById, pickIllustration } from '../../src/media/illustrations';
import { buildFrontPage } from '../../src/media/frontpage';
import { buildView } from '../../src/worker/protocol';
import { createWorld } from '../../src/engine/world';

describe('bilder i etapp 6', () => {
  it('varje kedjesteg pekar på en bild som finns i tabellen', () => {
    for (const d of CHAINS) for (const s of d.steps) if (s.image) expect(illustrationById(s.image), `${d.id}: ${s.image}`).toBeTruthy();
  });
  it('varje händelse får en bild ur tabellen', () => {
    const ids = new Set(ILLUSTRATIONS.map((i) => i.id));
    for (const t of EVENT_TEMPLATES) expect(ids.has(pickIllustration({ day: 1, title: t.titleSv.replaceAll('{bolag}', 'Testbolaget').replaceAll('{centralbank}', 'Riksbanken'), body: '', tone: 'neutral', sector: t.sectors?.[0] }).id)).toBe(true);
  });
  it('alla reserver finns och varje illustration har bildtext', () => {
    for (const i of ILLUSTRATIONS) { expect(i.caption.length).toBeGreaterThan(2); if (i.fallback) expect(illustrationById(i.fallback)).toBeTruthy(); }
  });
  it('en historisk kris ger en extra upplaga av Börsposten', () => {
    const w = startChain(createWorld({ mode: 'sandlåda', seed: 2, startCapitalSEK: 1e8, aiCount: 0, aiDifficulty: 'normal', eventFrequency: 0, antitrust: true, playerName: 'T' }), 'itbubblan');
    const fp = buildFrontPage(buildView(w, 0));
    expect(fp.special).toEqual({ title: 'IT-bubblan', era: '1999–2002' });
    expect(fp.lead.image.id).toBe('itbubblan');
    expect(fp.price).toBe('EXTRA UPPLAGA');
  });
});
