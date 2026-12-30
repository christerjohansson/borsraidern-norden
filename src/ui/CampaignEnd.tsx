import { useEffect } from 'preact/hooks';
import type { GameConfig } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { CHAPTERS } from '../engine/campaign';
import { chapterConfig, markPassed } from './campaignProgress';
import { pct } from './format';

/** Resultatet när ett kampanjkapitel är slut. */
export function CampaignEnd({ view, onStart }: { view: WorldView; onStart: (cfg: GameConfig) => void }) {
  const r = view.campaign?.result;
  useEffect(() => { if (r?.passed) markPassed(r.chapter); }, [r?.passed, r?.chapter]);
  if (!r) return null;
  const i = CHAPTERS.findIndex((c) => c.id === r.chapter);
  const ch = CHAPTERS[i], next = CHAPTERS[i + 1];
  const name = view.config.playerName;
  return (
    <div class="dialog-backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-label={`Kapitlet ${ch?.title ?? ''}`}>
        <p class="kicker">Kampanj · {ch?.era}</p>
        <h2>{r.passed ? `${ch?.title} är klarat` : `${ch?.title} är inte klarat`}</h2>
        <p>Du fick {pct(r.me)} mot {pct(r.index)} för NORDENINDEX.{r.banned ? ' Du fick handelsförbud under kapitlet, så det räknas inte som klarat.' : ''}</p>
        {ch?.lesson && <p class="hint">{ch.lesson}</p>}
        <div class="actions">
          {r.passed && next && <button type="button" class="primary" onClick={() => onStart(chapterConfig(next.id, name))}>Nästa kapitel: {next.title}</button>}
          {r.passed && !next && <p><strong>Du har klarat hela kampanjen.</strong></p>}
          <button type="button" onClick={() => onStart(chapterConfig(r.chapter, name))}>Försök igen</button>
          <button type="button" onClick={() => location.reload()}>Till startsidan</button>
        </div>
      </div>
    </div>
  );
}
