import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import type { OptionChain } from '../worker/instrumentsView';
import { kr, num, pct, price, trend } from './format';
import { Explain } from './Explain';
import { InstrumentPositions } from './InstrumentPositions';

const CONTRACT = 100;
export type StrategyName = 'covered_call' | 'protective_put' | 'straddle' | 'strangle' | 'bull_spread' | 'bear_spread' | 'butterfly' | 'calendar';
export const STRATEGIES: { id: StrategyName; namn: string; text: string }[] = [
  { id: 'covered_call', namn: 'Covered call', text: 'Äg aktien och sälj en köpoption: extra intäkt, men uppsidan begränsas.' },
  { id: 'protective_put', namn: 'Protective put', text: 'Äg aktien och köp en säljoption: en försäkring mot kursfall.' },
  { id: 'straddle', namn: 'Straddle', text: 'Köp och sälj­option på samma lösen: tjänar på en stor rörelse åt något håll.' },
  { id: 'strangle', namn: 'Strangle', text: 'Som straddle men med lösenpriser utanför pengarna: billigare, kräver större rörelse.' },
  { id: 'bull_spread', namn: 'Bull spread', text: 'Köp en köpoption och sälj en med högre lösen: begränsad vinst och förlust när kursen stiger.' },
  { id: 'bear_spread', namn: 'Bear spread', text: 'Köp en säljoption och sälj en med lägre lösen: tjänar när kursen faller.' },
  { id: 'butterfly', namn: 'Butterfly', text: 'Tjänar mest om kursen står still nära mittenlösenpriset.' },
  { id: 'calendar', namn: 'Kalenderspread', text: 'Sälj en kort och köp en lång option på samma lösen: tjänar på tidsvärdets förfall.' },
];
export interface Leg { key: string; qty: number }
const ok = (u: string, call: boolean, k: number, e: number) => `OPT:${u}:${call ? 'C' : 'P'}:${k}:${e}`;

/** Benen i en strategi (ett kontrakt per ben). 'STOCK' = 100 aktier i underliggande. */
export function strategyLegs(name: StrategyName, underlying: string, spot: number, expiries: number[], strikes: number[]): Leg[] {
  const i = strikes.reduce((best, k, j) => (Math.abs(k - spot) < Math.abs(strikes[best] - spot) ? j : best), 0);
  const k = (d: number) => strikes[Math.min(strikes.length - 1, Math.max(0, i + d))];
  const [e0, e1] = [expiries[0], expiries[1] ?? expiries[0]];
  switch (name) {
    case 'covered_call': return [{ key: 'STOCK', qty: CONTRACT }, { key: ok(underlying, true, k(1), e0), qty: -1 }];
    case 'protective_put': return [{ key: 'STOCK', qty: CONTRACT }, { key: ok(underlying, false, k(-1), e0), qty: 1 }];
    case 'straddle': return [{ key: ok(underlying, true, k(0), e0), qty: 1 }, { key: ok(underlying, false, k(0), e0), qty: 1 }];
    case 'strangle': return [{ key: ok(underlying, true, k(1), e0), qty: 1 }, { key: ok(underlying, false, k(-1), e0), qty: 1 }];
    case 'bull_spread': return [{ key: ok(underlying, true, k(0), e0), qty: 1 }, { key: ok(underlying, true, k(2), e0), qty: -1 }];
    case 'bear_spread': return [{ key: ok(underlying, false, k(0), e0), qty: 1 }, { key: ok(underlying, false, k(-2), e0), qty: -1 }];
    case 'butterfly': return [{ key: ok(underlying, true, k(-1), e0), qty: 1 }, { key: ok(underlying, true, k(0), e0), qty: -2 }, { key: ok(underlying, true, k(1), e0), qty: 1 }];
    case 'calendar': return [{ key: ok(underlying, true, k(0), e0), qty: -1 }, { key: ok(underlying, true, k(0), e1), qty: 1 }];
  }
}

/** Resultat vid första förfallet (inre värde minus premie, per kontrakt om 100). Långa ben efter förfallet räknas till inre värde. */
export function payoffAt(legs: Leg[], prices: number[], premium: (key: string) => number, spot: number): number[] {
  return prices.map((S) => legs.reduce((sum, l) => {
    if (l.key === 'STOCK') return sum + l.qty * (S - spot);
    const [, , cp, k] = l.key.split(':');
    const intrinsic = Math.max(0, cp === 'C' ? S - Number(k) : Number(k) - S);
    return sum + l.qty * CONTRACT * (intrinsic - premium(l.key));
  }, 0));
}

function Payoff({ values, prices, spot }: { values: number[]; prices: number[]; spot: number }) {
  const W = 360, H = 150, lo = Math.min(...values, 0), hi = Math.max(...values, 0), span = hi - lo || 1;
  const x = (i: number) => (i / (prices.length - 1)) * W, y = (v: number) => H - ((v - lo) / span) * H;
  const sx = ((spot - prices[0]) / (prices[prices.length - 1] - prices[0])) * W;
  return (
    <svg class="payoff" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Resultat vid förfall">
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} class="payoff-zero" />
      <line x1={sx} x2={sx} y1={0} y2={H} class="payoff-spot" />
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} class="payoff-line" />
    </svg>
  );
}

export function Derivat({ view, onAction, onChain, error }: { view: WorldView; onAction: (a: Action) => void; onChain: (u: string | null) => void; error?: string }) {
  const ins = view.instruments;
  const [und, setUnd] = useState('IDX');
  const [exp, setExp] = useState(0);
  const [qty, setQty] = useState(1);
  const [acc, setAcc] = useState('p-af');
  const [focus, setFocus] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<StrategyName>('straddle');
  useEffect(() => { onChain(und); return () => onChain(null); }, [und]);
  const chain: OptionChain | null = ins.chain && ins.chain.underlying === und ? ins.chain : null;
  const e = chain?.expiries[Math.min(exp, (chain?.expiries.length ?? 1) - 1)];
  const rows = chain && e ? chain.rows.filter((r) => r.expiry === e.day) : [];
  const trade = (key: string, q: number) => onAction({ type: 'deriv', accountId: acc, key, qty: q });
  const premiumMap = useMemo(() => new Map(chain?.rows.flatMap((r) => [[r.call.key, r.call.priceSEK], [r.put.key, r.put.priceSEK]]) ?? []), [chain]);
  const legs = chain ? strategyLegs(strategy, und, chain.spot, chain.expiries.map((x) => x.day), chain.strikes) : [];
  const prices = chain ? Array.from({ length: 41 }, (_, i) => chain.spot * (0.6 + (i * 0.8) / 40)) : [];
  const fxRatio = chain && chain.spot > 0 ? chain.spotSEK / chain.spot : 1;
  const payoff = chain ? payoffAt(legs, prices, (k) => (premiumMap.get(k) ?? 0) / fxRatio, chain.spot).map((v) => v * fxRatio) : [];
  const sel = focus ? rows.flatMap((r) => [r.call, r.put]).find((g) => g.key === focus) : undefined;
  const accounts = view.myAccounts.filter((a) => a.type === 'AF' || a.type === 'ISK');

  return (
    <section class="derivat">
      <h2><Explain term="option">Optioner</Explain> och <Explain term="termin">terminer</Explain></h2>
      <div class="field-row">
        <label class="field"><span>Underliggande</span>
          <select value={und} onChange={(ev) => { setUnd((ev.target as HTMLSelectElement).value); setFocus(null); }}>{ins.underlyings.map((u) => <option value={u.id}>{u.name}</option>)}</select>
        </label>
        <label class="field"><span>Konto</span><select value={acc} onChange={(ev) => setAcc((ev.target as HTMLSelectElement).value)}>{accounts.map((a) => <option value={a.id}>{a.label}</option>)}</select></label>
        <label class="field"><span>Antal kontrakt (à 100)</span><input type="number" min={1} value={qty} onInput={(ev) => setQty(Math.max(1, Math.floor(Number((ev.target as HTMLInputElement).value) || 1)))} /></label>
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      {!chain ? <p class="empty">Hämtar optionskedjan …</p> : (
        <>
          <p class="hint">Kurs {price(chain.spot)} {chain.currency}. {und === 'IDX' ? 'Pris per indexpunkt i kronor; ett kontrakt gäller 100 × index och avräknas kontant.' : 'Pris per aktie i kronor; ett kontrakt gäller 100 aktier.'}</p>
          <div role="tablist" aria-label="Förfallodag" class="seg">
            {chain.expiries.map((x, i) => <button type="button" role="tab" aria-selected={i === exp} onClick={() => setExp(i)}>{x.label}</button>)}
          </div>
          <table class="grid chain">
            <thead><tr><th class="num">Köpoption</th><th class="num">Δ</th><th></th><th class="num"><Explain term="losenpris">Lösen</Explain></th><th class="num">Säljoption</th><th class="num">Δ</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr class={r.strike <= chain.spot ? 'itm-call' : 'itm-put'}>
                  <td class="num"><button type="button" class="link" onClick={() => setFocus(r.call.key)}>{price(r.call.priceSEK)}</button></td>
                  <td class="num">{r.call.delta.toFixed(2).replace('.', ',')}</td>
                  <td class="nowrap"><button type="button" onClick={() => trade(r.call.key, qty)} aria-label={`Köp köpoption ${r.strike}`}>Köp</button> <button type="button" onClick={() => trade(r.call.key, -qty)} aria-label={`Sälj köpoption ${r.strike}`}>Sälj</button></td>
                  <td class="num strike">{price(r.strike)}</td>
                  <td class="num"><button type="button" class="link" onClick={() => setFocus(r.put.key)}>{price(r.put.priceSEK)}</button></td>
                  <td class="num">{r.put.delta.toFixed(2).replace('.', ',')}</td>
                  <td class="nowrap"><button type="button" onClick={() => trade(r.put.key, qty)} aria-label={`Köp säljoption ${r.strike}`}>Köp</button> <button type="button" onClick={() => trade(r.put.key, -qty)} aria-label={`Sälj säljoption ${r.strike}`}>Sälj</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {sel && (
            <dl class="keyfigs greeks">
              <div><dt><Explain term="delta">Delta</Explain></dt><dd>{sel.delta.toFixed(3).replace('.', ',')}</dd></div>
              <div><dt><Explain term="gamma">Gamma</Explain></dt><dd>{sel.gamma.toFixed(4).replace('.', ',')}</dd></div>
              <div><dt><Explain term="theta">Theta</Explain> per dag</dt><dd>{sel.theta.toFixed(3).replace('.', ',')}</dd></div>
              <div><dt><Explain term="vega">Vega</Explain> per %-enhet</dt><dd>{sel.vega.toFixed(3).replace('.', ',')}</dd></div>
            </dl>
          )}
          <h3><Explain term="optionsstrategi">Strategier</Explain></h3>
          <div class="field-row">
            <label class="field"><span>Strategi</span><select value={strategy} onChange={(ev) => setStrategy((ev.target as HTMLSelectElement).value as StrategyName)}>{STRATEGIES.map((s) => <option value={s.id}>{s.namn}</option>)}</select></label>
          </div>
          <p class="hint">{STRATEGIES.find((s) => s.id === strategy)!.text}</p>
          <Payoff values={payoff} prices={prices} spot={chain.spot} />
          <p class="order-est">Ben: {legs.map((l) => (l.key === 'STOCK' ? `${l.qty} aktier` : `${l.qty > 0 ? 'köp' : 'sälj'} ${Math.abs(l.qty)} ${l.key.split(':')[2] === 'C' ? 'köp' : 'sälj'}option ${price(Number(l.key.split(':')[3]))}`)).join(', ')}.</p>
          <button type="button" class="primary" disabled={legs.some((l) => l.key === 'STOCK') || und === 'IDX' && legs.some((l) => l.key === 'STOCK')} onClick={() => legs.forEach((l) => l.key !== 'STOCK' && trade(l.key, l.qty * qty))}>Lägg strategin ({qty} st)</button>
          {legs.some((l) => l.key === 'STOCK') && <p class="hint">Köp aktierna på bolagssidan först och lägg sedan optionsbenet i kedjan.</p>}
        </>
      )}

      <h3><Explain term="termin">Terminer</Explain></h3>
      <table class="grid">
        <thead><tr><th class="txt">Termin</th><th class="txt">Förfall</th><th class="num">Pris (kr)</th><th class="num">Kontrakt</th><th class="num"><Explain term="marginal">Marginal</Explain></th><th></th></tr></thead>
        <tbody>
          {ins.futures.map((f) => (
            <tr>
              <td class="txt">{f.name} <small>({num(f.multiplier)} {f.enhet})</small></td><td class="txt">{f.expiryLabel}</td>
              <td class="num">{price(f.priceSEK)}</td><td class="num">{kr(f.contractSEK)}</td><td class="num">{kr(f.contractSEK * f.marginPct)}</td>
              <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: 'p-af', key: f.key, qty })}>Köp</button> <button type="button" onClick={() => onAction({ type: 'deriv', accountId: 'p-af', key: f.key, qty: -qty })}>Sälj</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3><Explain term="krypto">Krypto</Explain></h3>
      <table class="grid">
        <thead><tr><th class="txt">Valuta</th><th class="num">Pris per kontrakt</th><th></th></tr></thead>
        <tbody>{view.capital.crypto.map((c) => (
          <tr><td class="txt">{c.name} <small>({String(c.unit).replace('.', ',')} per kontrakt)</small></td><td class="num">{kr(c.priceSEK)}</td>
            <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: 'p-af', key: c.key, qty })}>Köp</button> <button type="button" onClick={() => onAction({ type: 'deriv', accountId: 'p-af', key: c.key, qty: -qty })}>Sälj</button></td></tr>
        ))}</tbody>
      </table>
      <p class="hint">Krypto handlas bara på AF-kontot, kan inte blankas och svänger kraftigt. Vinster beskattas med 30 %.</p>
      <InstrumentPositions rows={ins.myDerivs.filter((d) => d.kind === 'option' || d.kind === 'future' || d.kind === 'crypto')} onAction={onAction} />
      <p class="hint">Terminer avräknas dagligen mot AF-kontot. <span class={trend(view.macro.sentiment)}>Stämning {pct(view.macro.sentiment, 0)}</span>.</p>
    </section>
  );
}
