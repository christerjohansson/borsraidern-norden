import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { kr, pct } from './format';
import { Explain } from './Explain';

/** Sparläget: månadssparande på ISK, vald fond och ränta på ränta. */
export function SaverPanel({ view, onAction }: { view: WorldView; onAction: (a: Action) => void }) {
  const s = view.saver!;
  const [monthly, setMonthly] = useState(s.monthlySEK);
  const [fund, setFund] = useState(s.fund ?? '');
  const funds = view.instruments.funds.filter((f) => !f.mine);
  const gain = s.depositedSEK > 0 ? s.valueSEK / s.depositedSEK - 1 : 0;
  return (
    <section class="saver" aria-label="Månadssparande">
      <h3>Ditt sparande</h3>
      <p>Insatt hittills {kr(s.depositedSEK)}. Värde på ISK {kr(s.valueSEK)}{s.depositedSEK > 0 ? ` (${pct(gain)})` : ''}.</p>
      <p class="hint"><Explain term="manadssparande">Varje månad</Explain> sätts beloppet in på ditt <Explain term="isk">ISK</Explain> och köper fonden du väljer. Avkastningen ger i sin tur avkastning, <Explain term="ranta_pa_ranta">ränta på ränta</Explain>. Hoppa ett år i taget och se hur sparandet växer.</p>
      <div class="field-row">
        <label class="field"><span>Månadssparande (kr)</span><input aria-label="Månadssparande (kr)" type="number" min={0} max={50000} step={100} value={monthly} onInput={(e) => setMonthly(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span>Fond</span><select aria-label="Fond" value={fund} onChange={(e) => setFund((e.target as HTMLSelectElement).value)}>
          <option value="">Ingen fond (pengarna stannar på kontot)</option>
          {funds.map((f) => <option value={`FND:${f.id}`}>{f.name}</option>)}
        </select></label>
        <button type="button" class="primary" onClick={() => onAction({ type: 'saverSettings', monthlySEK: monthly, fund: fund || null })}>Spara inställningen</button>
      </div>
    </section>
  );
}
