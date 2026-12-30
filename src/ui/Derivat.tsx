import { useEffect, useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import type { OptionChain } from '../worker/instrumentsView';
import { kr, num, pct, price, trend, meOf } from './format';
import { Explain } from './Explain';
import { InstrumentPositions } from './InstrumentPositions';
import { StrategyBuilder } from './StrategyBuilder';

export function Derivat({ view, onAction, onChain, error }: { view: WorldView; onAction: (a: Action) => void; onChain: (u: string | null) => void; error?: string }) {
  const ins = view.instruments;
  const [und, setUnd] = useState('IDX');
  const [exp, setExp] = useState(0);
  const [qty, setQty] = useState(1);
  const [acc, setAcc] = useState(`${meOf(view)}-af`);
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => { onChain(und); return () => onChain(null); }, [und]);
  const chain: OptionChain | null = ins.chain && ins.chain.underlying === und ? ins.chain : null;
  const e = chain?.expiries[Math.min(exp, (chain?.expiries.length ?? 1) - 1)];
  const rows = chain && e ? chain.rows.filter((r) => r.expiry === e.day) : [];
  const trade = (key: string, q: number) => onAction({ type: 'deriv', accountId: acc, key, qty: q });
  const sel = focus ? rows.flatMap((r) => [r.call, r.put]).find((g) => g.key === focus) : undefined;
  const accounts = view.myAccounts.filter((a) => a.type === 'AF' || a.type === 'ISK' || a.type === 'HOLDING');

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
          {e && <StrategyBuilder chain={chain} expiryDay={e.day} accountId={acc} qty={qty} onAction={onAction} />}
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
              <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: `${meOf(view)}-af`, key: f.key, qty })}>Köp</button> <button type="button" onClick={() => onAction({ type: 'deriv', accountId: `${meOf(view)}-af`, key: f.key, qty: -qty })}>Sälj</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3><Explain term="krypto">Krypto</Explain></h3>
      <table class="grid">
        <thead><tr><th class="txt">Valuta</th><th class="num">Pris per kontrakt</th><th></th></tr></thead>
        <tbody>{view.capital.crypto.map((c) => (
          <tr><td class="txt">{c.name} <small>({String(c.unit).replace('.', ',')} per kontrakt)</small></td><td class="num">{kr(c.priceSEK)}</td>
            <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: `${meOf(view)}-af`, key: c.key, qty })}>Köp</button> <button type="button" onClick={() => onAction({ type: 'deriv', accountId: `${meOf(view)}-af`, key: c.key, qty: -qty })}>Sälj</button></td></tr>
        ))}</tbody>
      </table>
      <p class="hint">Krypto handlas bara på AF-kontot, kan inte blankas och svänger kraftigt. Vinster beskattas med 30 %.</p>
      <InstrumentPositions rows={ins.myDerivs.filter((d) => d.kind === 'option' || d.kind === 'future' || d.kind === 'crypto')} onAction={onAction} />
      <p class="hint">Terminer avräknas dagligen mot AF-kontot. <span class={trend(view.macro.sentiment)}>Stämning {pct(view.macro.sentiment, 0)}</span>.</p>
    </section>
  );
}
