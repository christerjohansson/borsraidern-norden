import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { kr, num, pct, price, share, trend, meOf } from './format';
import { Explain } from './Explain';
import { InstrumentPositions } from './InstrumentPositions';

const KIND: Record<string, string> = { index: 'Indexfond', sektor: 'Sektorfond', ranta: 'Räntefond', bull3: 'Hävstång ×3', bear3: 'Omvänd hävstång ×3', egen: 'Egen fond' };

export function Fonder({ view, onAction, error }: { view: WorldView; onAction: (a: Action) => void; error?: string }) {
  const ins = view.instruments;
  const [qty, setQty] = useState(100);
  const [acc, setAcc] = useState(`${meOf(view)}-isk`);
  const [name, setName] = useState('');
  const [seed, setSeed] = useState(10_000_000);
  const [cid, setCid] = useState('');
  const [tqty, setTqty] = useState(1000);
  const accounts = view.myAccounts.filter((a) => a.type === 'AF' || a.type === 'ISK' || a.type === 'HOLDING');
  const listed = view.companies.filter((c) => c.status === 'listed').sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  const target = view.companies.find((c) => c.id === cid) ?? listed[0];
  const f = ins.myFund;
  return (
    <section class="fonder">
      <h2><Explain term="fond">Fonder</Explain> och <Explain term="etf">ETF</Explain></h2>
      <div class="field-row">
        <label class="field"><span>Konto</span><select value={acc} onChange={(e) => setAcc((e.target as HTMLSelectElement).value)}>{accounts.map((a) => <option value={a.id}>{a.label}</option>)}</select></label>
        <label class="field"><span>Antal andelar</span><input type="number" min={1} value={qty} onInput={(e) => setQty(Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1)))} /></label>
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <table class="grid">
        <thead><tr><th class="txt">Fond</th><th class="txt">Typ</th><th class="num"><Explain term="nav">NAV</Explain></th><th class="num">I år</th><th class="num"><Explain term="fondavgift">Avgift</Explain></th><th></th></tr></thead>
        <tbody>
          {ins.funds.map((x) => (
            <tr>
              <td class="txt">{x.name}</td><td class="txt">{KIND[x.kind] ?? x.kind}</td><td class="num">{price(x.navSEK)}</td><td class={`num ${trend(x.changeYTD)}`}>{pct(x.changeYTD)}</td><td class="num">{share(x.fee, 1)}</td>
              <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: acc, key: x.key, qty })}>Köp</button> <button type="button" onClick={() => onAction({ type: 'deriv', accountId: acc, key: x.key, qty: -qty })}>Sälj</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="hint">Hävstångsfonder ombalanseras varje dag och tappar värde när marknaden rör sig fram och tillbaka.</p>
      <InstrumentPositions rows={ins.myDerivs.filter((d) => d.kind === 'fund')} onAction={onAction} title="Dina fondandelar" />

      <h3>Din egen fond</h3>
      {!f ? (
        <>
          <p class="hint">Starta en fond med eget kapital. Sparare sätter in pengar när du slår index, och du får 20 % av överavkastningen i <Explain term="prestationsarvode">prestationsarvode</Explain>. En fond får äga högst 10 % av ett bolag.</p>
          <div class="field-row">
            <label class="field"><span>Fondens namn</span><input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="Raiderfonden" /></label>
            <label class="field"><span>Startkapital (kr)</span><input type="number" min={1e6} step={1e6} value={seed} onInput={(e) => setSeed(Number((e.target as HTMLInputElement).value))} /></label>
          </div>
          <button type="button" class="primary" onClick={() => onAction({ type: 'startFund', name, seedSEK: seed })}>Starta fonden</button>
        </>
      ) : (
        <>
          <dl class="keyfigs">
            <div><dt>Fond</dt><dd>{f.name}</dd></div><div><dt>NAV</dt><dd>{price(f.navSEK)} kr</dd></div>
            <div><dt>Förvaltat</dt><dd>{kr(f.valueSEK)}</dd></div><div><dt>Kassa</dt><dd>{kr(f.cashSEK)}</dd></div>
          </dl>
          <div class="field-row">
            <label class="field"><span>Bolag</span><select value={target?.id} onChange={(e) => setCid((e.target as HTMLSelectElement).value)}>{listed.map((c) => <option value={c.id}>{c.name}</option>)}</select></label>
            <label class="field"><span>Antal aktier</span><input type="number" min={1} value={tqty} onInput={(e) => setTqty(Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1)))} /></label>
          </div>
          {target && (
            <div class="actions">
              <button type="button" onClick={() => onAction({ type: 'fundTrade', fundId: f.id, companyId: target.id, cls: target.listedClasses[0].cls, qty: tqty })}>Fonden köper</button>
              <button type="button" onClick={() => onAction({ type: 'fundTrade', fundId: f.id, companyId: target.id, cls: target.listedClasses[0].cls, qty: -tqty })}>Fonden säljer</button>
            </div>
          )}
          {f.holdings.length > 0 && (
            <table class="grid">
              <thead><tr><th class="txt">Innehav</th><th class="num">Antal</th><th class="num">Värde</th><th class="num">Andel av bolaget</th></tr></thead>
              <tbody>{f.holdings.map((h) => <tr><td class="txt">{h.name} {h.cls}</td><td class="num">{num(h.qty)}</td><td class="num">{kr(h.valueSEK)}</td><td class="num">{share(h.stake, 2)}</td></tr>)}</tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
