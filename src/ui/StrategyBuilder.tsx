import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { OptionChain } from '../worker/instrumentsView';
import { STRATEGIES, legsFor, payoffAtExpiry, type StrategyKind } from '../engine/instruments/strategies';
import { kr, price } from './format';
import { Explain } from './Explain';

const CONTRACT = 100;

/** Diagram över vinst och förlust vid förfall (kronor). */
export function PayoffChart({ values, prices, spot }: { values: number[]; prices: number[]; spot: number }) {
  const W = 360, H = 150, lo = Math.min(...values, 0), hi = Math.max(...values, 0), span = hi - lo || 1;
  const x = (i: number) => (i / (prices.length - 1)) * W, y = (v: number) => H - ((v - lo) / span) * H;
  const sx = ((spot - prices[0]) / (prices[prices.length - 1] - prices[0])) * W;
  return (
    <svg class="payoff" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Vinst och förlust vid förfall">
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} class="payoff-zero" />
      <line x1={sx} x2={sx} y1={0} y2={H} class="payoff-spot" />
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} class="payoff-line" />
    </svg>
  );
}

/** Strategibyggaren: alla ben läggs i samma affär. */
export function StrategyBuilder({ chain, expiryDay, accountId, qty, onAction }: { chain: OptionChain; expiryDay: number; accountId: string; qty: number; onAction: (a: Action) => void }) {
  const [kind, setKind] = useState<StrategyKind>('straddle');
  const def = STRATEGIES.find((s) => s.kind === kind)!;
  const legs = legsFor(chain.underlying, kind, chain.strikes, expiryDay, qty);
  const fx = chain.spot > 0 ? chain.spotSEK / chain.spot : 1;
  const premium = new Map(chain.rows.flatMap((r) => [[r.call.key, r.call.priceSEK], [r.put.key, r.put.priceSEK]]));
  const netCostSEK = legs.reduce((s, l) => s + l.qty * CONTRACT * (premium.get(l.key) ?? 0), 0);
  const prices = Array.from({ length: 41 }, (_, i) => chain.spot * (0.6 + (i * 0.8) / 40));
  // Täckt köpoption och skyddande säljoption visas tillsammans med aktierna de bygger på.
  const stock = kind === 'tackt-kop' || kind === 'skyddande-salj' ? CONTRACT * qty : 0;
  const values = prices.map((S) => payoffAtExpiry(legs, S) * fx - netCostSEK + stock * (S - chain.spot) * fx);
  const legText = legs.map((l) => { const p = l.key.split(':'); return `${l.qty > 0 ? 'köp' : 'sälj'} ${Math.abs(l.qty)} ${p[2] === 'C' ? 'köp' : 'sälj'}option ${price(Number(p[3]))}`; }).join(', ');
  return (
    <div class="strategy">
      <h3><Explain term="optionsstrategi">Strategier</Explain></h3>
      <label class="field"><span>Strategi</span>
        <select value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value as StrategyKind)}>{STRATEGIES.map((s) => <option value={s.kind}>{s.name}</option>)}</select>
      </label>
      <p class="hint">{def.text}</p>
      <PayoffChart values={values} prices={prices} spot={chain.spot} />
      <p class="order-est">Ben: {legText}. {netCostSEK >= 0 ? `Kostar ${kr(netCostSEK)}` : `Ger ${kr(-netCostSEK)} i premie`}{stock ? `, och kräver ${stock} aktier på kontot` : ''}.</p>
      <button type="button" class="primary" onClick={() => onAction({ type: 'strategy', accountId, underlying: chain.underlying, kind, expiryDay, qty })}>Lägg strategin</button>
      <p class="hint">Alla ben läggs i samma affär. Går något ben inte igenom genomförs ingen del.</p>
    </div>
  );
}
