import { useState } from 'preact/hooks';
import type { Action, Country } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { COUNTRY_NAMES, price, meOf } from './format';
import { Explain } from './Explain';
import { InstrumentPositions } from './InstrumentPositions';
import { Riksbank } from './Riksbank';
import { SwapPanel } from './SwapPanel';

const COLORS: Record<Country, string> = { SE: '#2b6cb0', FI: '#2f855a', DK: '#c53030', NO: '#b7791f', IS: '#6b46c1' };
const p2 = (v: number) => `${(v * 100).toFixed(2).replace('.', ',')} %`;

function Curve({ curves }: { curves: WorldView['instruments']['yieldCurves'] }) {
  const W = 360, H = 160, pad = 28;
  const all = Object.values(curves).flat().map((p) => p.y);
  const lo = Math.min(0, ...all), hi = Math.max(...all) * 1.1 || 0.01;
  const x = (yrs: number) => pad + ((yrs - 2) / 8) * (W - pad * 2), y = (v: number) => H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2);
  return (
    <figure class="curve">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Avkastningskurvor för de nordiska länderna">
        {[2, 5, 10].map((t) => <text x={x(t)} y={H - 8} text-anchor="middle" class="axis">{t} år</text>)}
        {(Object.keys(curves) as Country[]).map((c) => <polyline class="curve-line" stroke={COLORS[c]} points={curves[c].map((p) => `${x(p.years)},${y(p.y)}`).join(' ')} />)}
      </svg>
      <figcaption>{(Object.keys(curves) as Country[]).map((c) => <span style={{ color: COLORS[c] }}>■ {COUNTRY_NAMES[c]} {p2(curves[c][2].y)} </span>)}</figcaption>
    </figure>
  );
}

export function Rantor({ view, onAction, error }: { view: WorldView; onAction: (a: Action) => void; error?: string }) {
  const ins = view.instruments;
  const [type, setType] = useState<'alla' | 'stat' | 'bostad' | 'foretag'>('alla');
  const [qty, setQty] = useState(10);
  const [acc, setAcc] = useState(`${meOf(view)}-af`);
  const bonds = ins.bonds.filter((b) => type === 'alla' || b.type === type).sort((a, b) => a.type.localeCompare(b.type) || a.issuerName.localeCompare(b.issuerName, 'sv') || a.yearsLeft - b.yearsLeft);
  const accounts = view.myAccounts.filter((a) => a.type === 'AF' || a.type === 'ISK' || a.type === 'HOLDING');
  const convertible = new Set(ins.bonds.filter((b) => b.convertible).map((b) => b.key));
  return (
    <section class="rantor">
      <h2><Explain term="obligation">Obligationer</Explain> och räntor</h2>
      <Riksbank view={view} />
      <Curve curves={ins.yieldCurves} />
      <p class="hint">En <Explain term="avkastningskurva">avkastningskurva</Explain> visar räntan för olika löptider. När räntan stiger faller obligationernas pris – mer ju längre <Explain term="duration">duration</Explain>.</p>
      <div class="field-row">
        <label class="field"><span>Typ</span><select value={type} onChange={(e) => setType((e.target as HTMLSelectElement).value as typeof type)}><option value="alla">Alla</option><option value="stat">Statsobligationer</option><option value="bostad">Bostadsobligationer</option><option value="foretag">Företagsobligationer</option></select></label>
        <label class="field"><span>Konto</span><select value={acc} onChange={(e) => setAcc((e.target as HTMLSelectElement).value)}>{accounts.map((a) => <option value={a.id}>{a.label}</option>)}</select></label>
        <label class="field"><span>Antal (nominellt 1 000 kr)</span><input type="number" min={1} value={qty} onInput={(e) => setQty(Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1)))} /></label>
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <table class="grid">
        <thead><tr><th class="txt">Emittent</th><th class="num">År kvar</th><th class="num"><Explain term="kupong">Kupong</Explain></th><th class="num">Ränta</th><th class="num">Pris (kr)</th><th></th></tr></thead>
        <tbody>
          {bonds.map((b) => (
            <tr>
              <td class="txt">{b.issuerName}{b.convertible && <small> · <Explain term="konvertibel">konvertibel</Explain></small>}{b.highYield && <small class="ned"> · <Explain term="hogavkastande">högavkastande</Explain></small>}</td>
              <td class="num">{b.yearsLeft.toFixed(1).replace('.', ',')}</td><td class="num">{p2(b.coupon)}</td><td class="num">{p2(b.yieldPct)}</td><td class="num">{price(b.priceSEK)}</td>
              <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: acc, key: b.key, qty })}>Köp</button> <button type="button" onClick={() => onAction({ type: 'deriv', accountId: acc, key: b.key, qty: -qty })}>Sälj</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <InstrumentPositions rows={ins.myDerivs.filter((d) => d.kind === 'bond')} onAction={onAction} title="Dina obligationer"
        extra={(d) => (convertible.has(d.key) && d.qty > 0 ? <button type="button" onClick={() => onAction({ type: 'convert', accountId: d.accountId, bondId: d.key.slice(4), qty: d.qty })}>Konvertera</button> : null)} />
      <SwapPanel view={view} onAction={onAction} />
    </section>
  );
}
