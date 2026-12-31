import type { WorldView } from '../worker/protocol';
import { kr, pct } from './format';
import { useFocus } from './Hotseat';

/** Målet och tiden som är kvar i ett scenario ur en modd. */
export function ScenarioGoal({ view }: { view: WorldView }) {
  const s = view.scenario;
  if (!s || s.result) return null;
  return <p class="notice scenario-goal"><strong>{s.title}.</strong> Mål: {s.goalText}. {Math.max(0, s.endDay - view.day)} börsdagar kvar.</p>;
}

export function ScenarioEnd({ view, onContinue }: { view: WorldView; onContinue: () => void }) {
  const s = view.scenario, r = s?.result;
  const btn = useFocus<HTMLButtonElement>(!!r && view.status !== 'pågår');
  if (!s || !r || view.status === 'pågår') return null;
  return (
    <div class="dialog-backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-label={s.title}>
        <h2>{r.passed ? 'Du nådde målet' : 'Du nådde inte målet'}</h2>
        <p>{s.goalText}. Din förmögenhet är {kr(r.worthSEK)}: {pct(r.me)} mot {pct(r.index)} för NORDENINDEX.{r.banned ? ' Du fick handelsförbud, så scenariot räknas inte som klarat.' : ''}</p>
        {s.lesson && <p class="hint">{s.lesson}</p>}
        <div class="actions">
          <button type="button" class="primary" ref={btn} onClick={onContinue}>Fortsätt spela</button>
          <button type="button" onClick={() => location.reload()}>Till startsidan</button>
        </div>
      </div>
    </div>
  );
}
