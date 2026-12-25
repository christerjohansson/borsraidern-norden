import { useState } from 'preact/hooks';

let gid = 0;
const nextId = () => `mxg${++gid}`;

/** Litet ytdiagram för nyckeltalskort. Grönt om serien steg, rött om den föll. */
export function Sparkline({ values, width = 92, height = 40 }: { values: number[]; width?: number; height?: number }) {
  const [id] = useState(nextId);
  const xs = values.filter((v) => Number.isFinite(v));
  if (xs.length < 2) return <svg class="mx-spark" width={width} height={height} aria-hidden="true" />;
  const lo = Math.min(...xs), hi = Math.max(...xs), span = hi - lo || 1;
  const pts = xs.map((v, i) => [(i / (xs.length - 1)) * width, height - 3 - ((v - lo) / span) * (height - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const up = xs[xs.length - 1] >= xs[0];
  const color = up ? 'var(--mx-green)' : 'var(--mx-red)';
  return (
    <svg class="mx-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={color} stop-opacity=".35" /><stop offset="1" stop-color={color} stop-opacity="0" /></linearGradient></defs>
      <path d={`${line}L${width} ${height}L0 ${height}Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} stroke-width="1.6" stroke-linejoin="round" />
    </svg>
  );
}

export interface Series { name: string; values: number[]; color: string; fill?: boolean }

/** Ytdiagram med två serier, axlar och en tooltip när man pekar. */
export function AreaChart({ series, labels, format, height = 260 }: { series: Series[]; labels: string[]; format: (v: number) => string; height?: number }) {
  const [id] = useState(nextId);
  const [hover, setHover] = useState<number | null>(null);
  const W = 760, H = height, L = 52, R = 12, T = 12, B = 28;
  const n = Math.max(...series.map((s) => s.values.length));
  if (n < 2) return <p class="empty">Diagrammet fylls på när tiden går.</p>;
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.05 || 1;
  lo -= pad; hi += pad;
  const X = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const path = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const labelIdx = Array.from({ length: Math.min(7, labels.length) }, (_, i) => Math.round((i * (labels.length - 1)) / Math.max(1, Math.min(7, labels.length) - 1)));
  const move = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((x - L) / (W - L - R)) * (n - 1)))));
  };
  return (
    <div class="mx-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.name).join(' och ')} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--mx-green)" stop-opacity=".28" /><stop offset="1" stop-color="var(--mx-green)" stop-opacity="0" /></linearGradient></defs>
        {ticks.map((t) => <g><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} class="mx-grid" /><text x={L - 8} y={Y(t) + 4} text-anchor="end" class="mx-axis">{format(t)}</text></g>)}
        {labelIdx.map((i) => <text x={X(i)} y={H - 6} text-anchor="middle" class="mx-axis">{labels[i]}</text>)}
        {series.map((s) => s.fill && <path d={`${path(s.values)}L${X(s.values.length - 1)} ${H - B}L${X(0)} ${H - B}Z`} fill={`url(#${id})`} />)}
        {series.map((s) => <path d={path(s.values)} fill="none" stroke={s.color} stroke-width={s.fill ? 2 : 1.5} stroke-dasharray={s.fill ? undefined : '4 4'} />)}
        {hover !== null && <line x1={X(hover)} x2={X(hover)} y1={T} y2={H - B} class="mx-hoverline" />}
        {hover !== null && series.map((s) => Number.isFinite(s.values[hover]) && <circle cx={X(hover)} cy={Y(s.values[hover])} r="4" fill={s.color} stroke="#fff" stroke-width="2" />)}
      </svg>
      {hover !== null && (
        <div class="mx-tooltip" style={{ left: `${(X(hover) / W) * 100}%` }}>
          <p class="mx-tooltip-title">{labels[hover]}</p>
          {series.map((s) => <p><i style={{ background: s.color }} />{s.name}<strong>{Number.isFinite(s.values[hover]) ? format(s.values[hover]) : '–'}</strong></p>)}
        </div>
      )}
    </div>
  );
}
