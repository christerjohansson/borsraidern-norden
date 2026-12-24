import type { Speed } from '../worker/protocol';

const SPEEDS: { v: Speed; label: string; title: string }[] = [
  { v: 0, label: 'Paus', title: 'Pausa tiden' }, { v: 1, label: '1×', title: '1 börsdag per sekund' },
  { v: 5, label: '5×', title: '5 börsdagar per sekund' }, { v: 20, label: '20×', title: '20 börsdagar per sekund' },
];
export function TimeControls({ speed, onSpeed, onSkip, disabled }: { speed: Speed; onSpeed: (s: Speed) => void; onSkip: () => void; disabled?: boolean }) {
  return (
    <div class="time" role="group" aria-label="Tid">
      {SPEEDS.map((s) => <button type="button" title={s.title} aria-pressed={speed === s.v} disabled={disabled} onClick={() => onSpeed(s.v)}>{s.label}</button>)}
      <button type="button" disabled={disabled} onClick={onSkip} title="Hoppa till nästa kvartal">Nästa kvartal</button>
    </div>
  );
}
