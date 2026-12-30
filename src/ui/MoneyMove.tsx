import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { dividendTax312 } from '../engine/holding';
import { kr } from './format';
import { Explain } from './Explain';

type Acc = WorldView['myAccounts'][number];
const MOVABLE = ['AF', 'ISK', 'KF', 'HOLDING'];

/** Tillåtna mottagare: mellan AF, ISK och KF fritt; holdingbolaget bara till och från AF-kontot. */
function targetsFor(from: Acc | undefined, all: Acc[]): Acc[] {
  if (!from) return [];
  return all.filter((a) => a.id !== from.id && (from.type === 'HOLDING' ? a.type === 'AF' : a.type === 'HOLDING' ? from.type === 'AF' : true));
}

/** Flytta pengar mellan spelarens konton: överföring, tillskott till holdingbolaget eller utdelning därifrån. */
export function MoneyMove({ view, onAction }: { view: WorldView; onAction: (a: Action) => void }) {
  const all = view.myAccounts.filter((a) => MOVABLE.includes(a.type) && !a.ownerId.startsWith('company:'));
  const [fromId, setFromId] = useState(all.find((a) => a.type === 'AF')?.id ?? all[0]?.id);
  const from = all.find((a) => a.id === fromId);
  const targets = targetsFor(from, all);
  const [toPick, setToPick] = useState<string | undefined>(undefined);
  const to = targets.find((a) => a.id === toPick) ?? targets[0];
  const [amount, setAmount] = useState(100_000);
  if (!from || !to) return null;
  const amt = Math.max(0, Math.round(amount));
  const fmt = kr(amt).replace(/\u00a0/g, ' ');
  let label: string, action: Action, note: string | null = null;
  if (to.type === 'HOLDING') {
    label = `Skjut till ${fmt} till ${to.label}`;
    action = { type: 'holdingContribution', amountSEK: amt };
    note = 'Ett aktieägartillskott ökar holdingbolagets kassa. Det är inte skattepliktigt för bolaget.';
  } else if (from.type === 'HOLDING') {
    const tax = dividendTax312(amt, from.ownerDividendYTD ?? 0);
    label = `Ta utdelning ${fmt} från ${from.label} till ${to.label}`;
    action = { type: 'holdingDividend', amountSEK: amt };
    note = `Utdelningen beskattas enligt 3:12-reglerna: ${kr(tax)} i skatt, ${kr(amt - tax)} kommer in på AF-kontot.`;
  } else {
    label = `Flytta ${fmt} från ${from.label} till ${to.label}`;
    action = { type: 'transfer', fromAccountId: from.id, toAccountId: to.id, amountSEK: amt };
  }
  return (
    <section class="money-move">
      <h3>Flytta pengar</h3>
      <div class="field-row">
        <label class="field"><span>Från</span>
          <select aria-label="Från" value={from.id} onChange={(e) => { setFromId((e.target as HTMLSelectElement).value); setToPick(undefined); }}>
            {all.map((a) => <option value={a.id}>{a.label} – {kr(a.cashSEK)}</option>)}
          </select>
        </label>
        <label class="field"><span>Till</span>
          <select aria-label="Till" value={to.id} onChange={(e) => setToPick((e.target as HTMLSelectElement).value)}>
            {targets.map((a) => <option value={a.id}>{a.label} – {kr(a.cashSEK)}</option>)}
          </select>
        </label>
        <label class="field"><span>Belopp (kr)</span><input type="number" min={0} step={10000} aria-label="Belopp (kr)" value={amount} onInput={(e) => setAmount(Number((e.target as HTMLInputElement).value))} /></label>
      </div>
      <div class="actions wrap">
        {[0.25, 0.5, 1].map((f) => <button type="button" onClick={() => setAmount(Math.floor(from.cashSEK * f))}>{Math.round(f * 100)} %</button>)}
        <button type="button" class="primary" disabled={amt <= 0 || amt > from.cashSEK} onClick={() => onAction(action)}>{label}</button>
      </div>
      {note && <p class="hint">{note}</p>}
      {amt > from.cashSEK && <p class="hint">Det finns bara {kr(from.cashSEK)} i likvida medel på {from.label}.</p>}
      <p class="hint">Pengar på <Explain term="isk">ISK</Explain> och <Explain term="kapitalforsakring">KF</Explain> beskattas med schablonskatt. Holdingbolaget tar emot pengar bara från AF-kontot.</p>
    </section>
  );
}
