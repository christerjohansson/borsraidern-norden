import { useState } from 'preact/hooks';
import type { Action, Country } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { COUNTRY_NAMES, kr, meOf } from './format';
import { Explain } from './Explain';
import { InstrumentPositions } from './InstrumentPositions';

const p2 = (v: number) => `${(v * 100).toFixed(2).replace('.', ',')} %`;

/** Ränteswappar: betala fast och ta emot Stibor, eller tvärtom. */
export function SwapPanel({ view, onAction }: { view: WorldView; onAction: (a: Action) => void }) {
  const [country, setCountry] = useState<Country>('SE');
  const [qty, setQty] = useState(10);
  const rows = view.rates.swaps.filter((s) => s.country === country);
  const stibor = (view.rates.banks.find((b) => b.country === country)?.rate ?? 0) + 0.002;
  return (
    <section class="swaps">
      <h3><Explain term="ranteswap">Ränteswappar</Explain></h3>
      <p class="hint">Ett kontrakt gäller 1 miljon kronor. Den som betalar fast tjänar på att räntorna stiger. Rörlig ränta (<Explain term="stibor">Stibor</Explain>) är nu {p2(stibor)}. Säkerhet: 30 000 kr per kontrakt.</p>
      <div class="field-row">
        <label class="field"><span>Land</span><select value={country} onChange={(e) => setCountry((e.target as HTMLSelectElement).value as Country)}>{(Object.keys(COUNTRY_NAMES) as Country[]).map((c) => <option value={c}>{COUNTRY_NAMES[c]}</option>)}</select></label>
        <label class="field"><span>Antal kontrakt</span><input type="number" min={1} value={qty} onInput={(e) => setQty(Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1)))} /></label>
      </div>
      <table class="grid">
        <thead><tr><th class="txt">Löptid</th><th class="num">Fast ränta</th><th class="num">Nominellt</th><th></th></tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr>
              <td class="txt">{s.years} år</td><td class="num">{p2(Math.round(s.rate * 10000) / 10000)}</td><td class="num">{kr(qty * 1e6)}</td>
              <td class="nowrap">
                <button type="button" onClick={() => onAction({ type: 'deriv', accountId: `${meOf(view)}-af`, key: s.key, qty })}>Betala fast</button>{' '}
                <button type="button" onClick={() => onAction({ type: 'deriv', accountId: `${meOf(view)}-af`, key: s.key, qty: -qty })}>Ta emot fast</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <InstrumentPositions rows={view.instruments.myDerivs.filter((d) => d.kind === 'swap')} onAction={onAction} title="Dina swappar" />
    </section>
  );
}
