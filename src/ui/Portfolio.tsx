import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { kr, pct, share, trend, big, smallShare } from './format';
import { Explain } from './Explain';

export function Portfolio({ view, onAction, onSelect, error }: { view: WorldView; onAction: (a: Action) => void; onSelect: (id: string) => void; error?: string }) {
  const [amount, setAmount] = useState(1_000_000);
  const byId = new Map(view.companies.map((c) => [c.id, c]));
  const af = view.myAccounts.find((a) => a.type === 'AF')!;
  const isk = view.myAccounts.find((a) => a.type === 'ISK')!;
  const fxOf = (cid: string) => { const c = byId.get(cid)!; const shares = c.marketCapSEK / (c.price || 1); return shares ? c.marketCapSEK / (shares * c.price) : 1; };
  return (
    <section class="portfolio">
      <h2>Min portfölj</h2>
      <div class="accounts">
        {view.myAccounts.map((a) => (
          <div class={`account ${a.marginCall ? 'warn' : ''}`}>
            <h3>{a.type === 'ISK' ? <Explain term="isk">ISK</Explain> : <Explain term="af-konto">AF-konto</Explain>}</h3>
            <p class="account-value">{kr(a.valueSEK)}</p>
            <dl>
              <div><dt>Likvida medel</dt><dd>{kr(a.cashSEK)}</dd></div>
              {a.type === 'AF' && <div><dt>Lån</dt><dd>{kr(a.loanSEK)}</dd></div>}
              {a.type === 'AF' && <div><dt><Explain term="belaningsgrad">Belåningsgrad</Explain></dt><dd>{Number.isFinite(a.ltv) ? share(a.ltv) : '–'} av max {share(a.maxLtv)}</dd></div>}
              <div><dt><Explain term="kapitalvinst">Realiserat i år</Explain></dt><dd class={trend(a.realizedGainsYTD)}>{kr(a.realizedGainsYTD)}</dd></div>
            </dl>
            {a.marginCall && <p class="error">Marginalkrav! Sälj innehav eller sätt in pengar, annars tvångssäljer banken.</p>}
          </div>
        ))}
      </div>

      <div class="field-row money">
        <label class="field"><span>Belopp (kr)</span><input type="number" step={100000} value={amount} onInput={(e) => setAmount(Number((e.target as HTMLInputElement).value))} /></label>
        <button type="button" onClick={() => onAction({ type: 'borrow', accountId: af.id, amountSEK: amount })}>Låna till AF ({big(af.borrowRoom)} kr möjligt)</button>
        <button type="button" onClick={() => onAction({ type: 'repayLoan', accountId: af.id, amountSEK: amount })}>Amortera</button>
        <button type="button" onClick={() => onAction({ type: 'transfer', fromAccountId: af.id, toAccountId: isk.id, amountSEK: amount })}>AF → ISK</button>
        <button type="button" onClick={() => onAction({ type: 'transfer', fromAccountId: isk.id, toAccountId: af.id, amountSEK: amount })}>ISK → AF</button>
      </div>
      {error && <p class="error" role="alert">{error}</p>}

      <h3>Innehav</h3>
      {view.myAccounts.every((a) => a.positions.length === 0) ? (
        <p class="empty">Du äger inga aktier än. Öppna Marknad, välj ett bolag och lägg en köporder.</p>
      ) : (
        <div class="table-wrap">
          <table class="grid">
            <thead><tr><th class="txt">Bolag</th><th class="txt">Konto</th><th class="num">Antal</th><th class="num">Värde</th><th class="num">Resultat</th><th class="num">Röster</th></tr></thead>
            <tbody>
              {view.myAccounts.flatMap((a) => a.positions.map((p) => {
                const c = byId.get(p.companyId);
                if (!c) return null;
                const value = p.qty * c.price * fxOf(c.id);
                const cost = p.qty * p.avgCost;
                return (
                  <tr onClick={() => onSelect(c.id)}>
                    <td class="txt"><button type="button" class="link">{c.name}</button> <small>{p.cls}{p.qty < 0 ? ' · blankad' : ''}</small></td>
                    <td class="txt">{a.type === 'ISK' ? 'ISK' : 'AF'}</td>
                    <td class="num">{p.qty.toLocaleString('sv-SE')}</td>
                    <td class="num">{kr(value)}</td>
                    <td class={`num ${trend(value - cost)}`}>{pct(cost !== 0 ? (value - cost) / Math.abs(cost) : 0)}</td>
                    <td class="num">{share(c.myVotes)}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      )}

      <h3>Ställning</h3>
      <table class="grid">
        <thead><tr><th class="txt">Spelare</th><th class="num">Förmögenhet</th><th class="num">Kontrollerar</th></tr></thead>
        <tbody>
          {[...view.players].sort((a, b) => b.netWorthSEK - a.netWorthSEK).map((p) => (
            <tr class={p.isHuman ? 'me' : ''}><td class="txt"><span class="swatch" style={{ background: p.color }} /> {p.name}{p.style ? <small> {p.style}</small> : null}</td><td class="num">{kr(p.netWorthSEK)}</td><td class="num">{smallShare(p.controlShare)} av börsvärdet</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
