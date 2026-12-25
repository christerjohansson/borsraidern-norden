import type { Action } from '../engine/types';
import type { Dilemma } from '../engine/capital/types';

/** Ett etiskt dilemma. Spelet är pausat tills du väljer. */
export function DilemmaDialog({ dilemma, onAction }: { dilemma: Dilemma; onAction: (a: Action) => void }) {
  return (
    <div class="dialog-backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dilemma-title">
        <p class="dialog-kicker">Ett val – spelet är pausat</p>
        <h2 id="dilemma-title">{dilemma.title}</h2>
        <p>{dilemma.text}</p>
        <div class="dialog-options">
          {dilemma.options.map((o) => <button type="button" class={o.legal ? 'primary' : ''} onClick={() => onAction({ type: 'dilemma', id: dilemma.id, choice: o.id })}>{o.label}</button>)}
        </div>
        <p class="hint">Val som bryter mot lagen kan ge vinst – men också böter, kursras och näringsförbud om de upptäcks.</p>
      </div>
    </div>
  );
}
