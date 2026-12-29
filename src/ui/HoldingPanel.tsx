import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { dividendTax312 } from '../engine/holding';
import { kr, meOf } from './format';
import { Explain } from './Explain';

export function HoldingPanel({ view, onAction }: { view: WorldView; onAction: (a: Action) => void }) {
  const h = view.myAccounts.find((a) => a.type === 'HOLDING');
  const [name, setName] = useState(`${view.players.find((p) => p.id === meOf(view))?.name ?? view.config.playerName} Invest AB`);
  const [amount, setAmount] = useState(1_000_000);
  if (!h) {
    return (
      <section class="holding">
        <h3><Explain term="holdingbolag">Holdingbolag</Explain></h3>
        <p class="hint">Ett eget aktiebolag kan äga aktier skattefritt om innehaven är <Explain term="naringsbetingade">näringsbetingade</Explain>. Du betalar skatt när du tar ut pengar.</p>
        <div class="field-row">
          <label class="field"><span>Holdingbolagets namn</span><input aria-label="Holdingbolagets namn" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
          <button type="button" class="primary" onClick={() => onAction({ type: 'foundHolding', name })}>Grunda holdingbolag (25 000 kr)</button>
        </div>
      </section>
    );
  }
  const tax = dividendTax312(Math.max(0, amount), h.ownerDividendYTD ?? 0);
  return (
    <section class="holding">
      <h3>{h.name} <small>holdingbolag</small></h3>
      <p class="account-value">{kr(h.valueSEK)}</p>
      <p class="hint">Likvida medel {kr(h.cashSEK)} · utdelat till dig i år {kr(h.ownerDividendYTD ?? 0)} · skattepliktigt i bolaget i år {kr(h.taxableYTD)}</p>
      <div class="field-row money">
        <label class="field"><span>Belopp till eller från holdingbolaget (kr)</span><input aria-label="Belopp till eller från holdingbolaget (kr)" type="number" step={100000} value={amount} onInput={(e) => setAmount(Number((e.target as HTMLInputElement).value))} /></label>
        <button type="button" onClick={() => onAction({ type: 'holdingContribution', amountSEK: amount })}><Explain term="aktieagartillskott">Tillskott</Explain> från AF</button>
        <button type="button" onClick={() => onAction({ type: 'holdingDividend', amountSEK: amount })}>Utdelning till dig</button>
      </div>
      <p class="order-est">Utdelning på {kr(amount)} ger <Explain term="tre-tolv">3:12-skatt</Explain> {kr(tax)}, du får {kr(amount - tax)}.</p>
    </section>
  );
}
