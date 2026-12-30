import { describe, it, expect } from 'vitest';
import { createWorld, stepDay } from '../../src/engine/world';
import { CHAPTERS, CAMPAIGN_START_DAY, chapterEndDay, stepCampaign } from '../../src/engine/campaign';
import type { GameConfig, World } from '../../src/engine/types';

const cfg: GameConfig = { mode: 'sandlåda', seed: 61, startCapitalSEK: 1e7, aiCount: 1, aiDifficulty: 'normal', eventFrequency: 1, antitrust: true, playerName: 'Test' };

describe('historisk kampanj', () => {
  it('har sju kapitel i historisk ordning', () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual(['tandsticksimperiet', 'ranta500', 'itbubblan', 'finanskrisen', 'penningtvatt', 'rantechocken', 'noteringsboomen']);
    expect(CHAPTERS[0].era).toBe('1929–1932');
    expect(chapterEndDay('tandsticksimperiet')).toBe(CAMPAIGN_START_DAY + 147 + 60);
  });

  it('kapitlets kris startar dag 20 och inga andra kriser startar', () => {
    let w = createWorld({ ...cfg, campaign: { chapter: 'itbubblan' } });
    for (let d = 0; d < CAMPAIGN_START_DAY + 1; d++) w = stepDay(w);
    expect(w.chains?.map((c) => c.id)).toEqual(['itbubblan']);
    expect(w.chains![0].startDay).toBe(CAMPAIGN_START_DAY);
  });

  it('kapitlet slutar med ett resultat: klarat om du slog index utan handelsförbud', () => {
    const w0 = createWorld({ ...cfg, campaign: { chapter: 'noteringsboomen' } });
    const end = chapterEndDay('noteringsboomen');
    const base: World = { ...w0, day: end, chains: [{ id: 'noteringsboomen', startDay: CAMPAIGN_START_DAY, step: 4, done: true, indexStart: 100, worthStart: 1e7 }], indexHistory: [100, 105] };
    const rich = (x: World): World => ({ ...x, accounts: x.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: 1.2e7 } : a)) });
    const won = stepCampaign(rich(base));
    expect(won.campaignResult).toMatchObject({ chapter: 'noteringsboomen', passed: true });
    expect(won.status).toBe('mål_uppnått');
    const banned = stepCampaign(rich({ ...base, players: base.players.map((p) => (p.id === 'p' ? { ...p, tradingBanUntil: 10 } : p)) }));
    expect(banned.campaignResult!.passed).toBe(false);
    expect(banned.status).toBe('förlorat');
    const poor = stepCampaign({ ...base, accounts: base.accounts.map((a) => (a.id === 'p-af' ? { ...a, cashSEK: 9e6 } : a)) });
    expect(poor.campaignResult!.passed).toBe(false);
    expect(stepCampaign({ ...base, day: end - 1 }).campaignResult).toBeUndefined();
  });

  it('utan kampanj händer inget', () => {
    const w = createWorld(cfg);
    const x: World = { ...w, day: CAMPAIGN_START_DAY };
    expect(stepCampaign(x)).toBe(x);
  });
});
