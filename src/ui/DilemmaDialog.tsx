import type { Action } from '../engine/types';
import type { Dilemma } from '../engine/capital/types';

/** Ett etiskt dilemma. I enspelarläget är spelet pausat tills du väljer; i ett spelrum finns en tidsfrist. */
export function DilemmaDialog({ dilemma, onAction, day, myTurn }: { dilemma: Dilemma; onAction: (a: Action) => void; day?: number; /** Vid samma dator väntar spelet tills du har valt. */ myTurn?: boolean }) {
  const left = !myTurn && dilemma.deadline !== undefined && day !== undefined ? Math.max(0, dilemma.deadline - day) : undefined;
  return (
    <div class="dialog-backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dilemma-title">
        <p class="dialog-kicker">{left === undefined ? (myTurn ? 'Ett val innan din tur är klar' : 'Ett val – spelet är pausat') : `Ett val – ${left} ${left === 1 ? 'börsdag' : 'börsdagar'} kvar`}</p>
        <h2 id="dilemma-title">{dilemma.title}</h2>
        <p>{dilemma.text}</p>
        <div class="dialog-options">
          {dilemma.options.map((o) => <button type="button" class={o.legal ? 'primary' : ''} onClick={() => onAction({ type: 'dilemma', id: dilemma.id, choice: o.id })}>{o.label}</button>)}
        </div>
        <p class="hint">Val som bryter mot lagen kan ge vinst – men också böter, kursras och näringsförbud om de upptäcks.{left !== undefined ? ' Väljer du inte i tid väljs det lagliga alternativet åt dig.' : ''}</p>
      </div>
    </div>
  );
}
