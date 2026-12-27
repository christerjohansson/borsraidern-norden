import type { Action } from '../engine/types';
import type { DerivRow } from '../worker/instrumentsView';
import { kr, num, trend } from './format';

/** Lista över egna instrumentpositioner med knapp för att stänga. */
export function InstrumentPositions({ rows, onAction, title = 'Dina positioner', extra }: { rows: DerivRow[]; onAction: (a: Action) => void; title?: string; extra?: (d: DerivRow) => preact.ComponentChildren }) {
  if (!rows.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <table class="grid">
        <thead><tr><th class="txt">Instrument</th><th class="txt">Konto</th><th class="num">Antal</th><th class="num">Värde</th><th class="num">Resultat</th><th></th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr>
              <td class="txt">{d.label}</td><td class="txt">{d.accountLabel}</td><td class="num">{num(d.qty)}</td>
              <td class="num">{d.kind === 'future' ? '–' : kr(d.valueSEK)}</td><td class={`num ${trend(d.pnlSEK)}`}>{kr(d.pnlSEK)}</td>
              <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: d.accountId, key: d.key, qty: -d.qty })}>Stäng</button>{extra && <> {extra(d)}</>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
