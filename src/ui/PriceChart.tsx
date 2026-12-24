import { useState } from 'preact/hooks';

const RANGES = [{ id: '3m', label: '3 mån', days: 63 }, { id: '1y', label: '1 år', days: 252 }, { id: 'max', label: 'Allt', days: Infinity }];
/** Enkel kursgraf i SVG. */
export function PriceChart({ data, height = 160, label }: { data: number[]; height?: number; label: string }) {
  const [range, setRange] = useState('1y');
  const days = RANGES.find((r) => r.id === range)!.days;
  const xs = data.slice(Number.isFinite(days) ? -days - 1 : 0);
  if (xs.length < 2) return <p class="hint">Grafen fylls på när börsdagarna går.</p>;
  const w = 600, h = height, pad = 4;
  const min = Math.min(...xs), max = Math.max(...xs);
  const span = max - min || 1;
  const pts = xs.map((v, i) => `${(pad + (i / (xs.length - 1)) * (w - 2 * pad)).toFixed(1)},${(h - pad - ((v - min) / span) * (h - 2 * pad)).toFixed(1)}`).join(' ');
  const up = xs[xs.length - 1] >= xs[0];
  return (
    <figure class="chart">
      <div class="chart-ranges" role="group" aria-label="Tidsperiod">
        {RANGES.map((r) => <button type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>)}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <polyline points={pts} fill="none" class={up ? 'line-up' : 'line-down'} stroke-width="2" vector-effect="non-scaling-stroke" />
      </svg>
    </figure>
  );
}
