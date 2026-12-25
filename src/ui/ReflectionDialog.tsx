import { useState } from 'preact/hooks';
import type { Action, Reflection } from '../engine/types';
import { pct } from './format';

/** Efter en historisk kris: jämför dina beslut med marknaden och svara på tre frågor. */
export function ReflectionDialog({ reflection, onAction }: { reflection: Reflection; onAction: (a: Action) => void }) {
  const [answers, setAnswers] = useState(reflection.questions.map(() => ''));
  const set = (i: number, v: string) => setAnswers(answers.map((a, j) => (j === i ? v : a)));
  return (
    <div class="dialog-backdrop">
      <div class="dialog reflection-dialog" role="dialog" aria-modal="true" aria-labelledby="refl-title">
        <p class="dialog-kicker">Efter krisen</p>
        <h2 id="refl-title">{reflection.title}</h2>
        <div class="refl-compare">
          <div><span>Din förmögenhet</span><strong class={reflection.me >= 0 ? 'up' : 'ned'}>{pct(reflection.me)}</strong></div>
          <div><span>NORDENINDEX</span><strong class={reflection.index >= 0 ? 'up' : 'ned'}>{pct(reflection.index)}</strong></div>
          <div><span>Dina affärer</span><strong>{reflection.trades}</strong></div>
        </div>
        <p>{reflection.lesson}</p>
        {reflection.questions.map((q, i) => (
          <label class="field"><span>{q}</span><textarea rows={2} value={answers[i]} onInput={(e) => set(i, (e.target as HTMLTextAreaElement).value)} /></label>
        ))}
        <div class="dialog-options">
          <button type="button" class="primary" onClick={() => onAction({ type: 'reflect', id: reflection.id, answers })}>Spara svaren</button>
          <button type="button" onClick={() => onAction({ type: 'reflect', id: reflection.id, answers: [] })}>Hoppa över</button>
        </div>
      </div>
    </div>
  );
}
