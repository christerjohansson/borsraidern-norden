import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { kr, pct, share, trend, big, smallShare, meOf } from './format';
import { Explain } from './Explain';
import { HoldingPanel } from './HoldingPanel';
import { InstrumentPositions } from './InstrumentPositions';

export function Portfolio({ view, onAction, onSelect, error }: { view: WorldView; onAction: (a: Action) => void; onSelect: (id: string) => void; error?: string }) {
  const [amount, setAmount] = useState(1_000_000);
  const byId = new Map(view.companies.map((c) => [c.id, c]));
  const af = view.myAccounts.find((a) => a.type === 'AF')!;
  const isk = view.myAccounts.find((a) => a.type === 'ISK')!;
  const kf = view.myAccounts.find((a) => a.type === 'KF');
  return (
    <section class="portfolio">
      <h2>Min portfölj</h2>
      <div class="accounts">
        {view.myAccounts.filter((a) => a.type !== 'HOLDING').map((a) => (
          <div class={`account ${a.marginCall ? 'warn' : ''}`}>
            <h3>{a.type === 'ISK' ? <Explain term="isk">ISK</Explain> : a.type === 'AF' ? <Explain term="af-konto">AF-konto</Explain> : a.type === 'KF' ? <Explain term="kapitalforsakring">Kapitalförsäkring</Explain> : a.label}</h3>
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
        {kf && <button type="button" onClick={() => onAction({ type: 'transfer', fromAccountId: af.id, toAccountId: kf.id, amountSEK: amount })}>AF → KF</button>}
        {kf && <button type="button" onClick={() => onAction({ type: 'transfer', fromAccountId: kf.id, toAccountId: af.id, amountSEK: amount })}>KF → AF</button>}
      </div>
      {error && <p class="error" role="alert">{error}</p>}

      <HoldingPanel view={view} onAction={onAction} />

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
                const value = p.qty * c.price * c.fxToSEK;
                const cost = p.qty * p.avgCost;
                return (
                  <tr onClick={() => onSelect(c.id)}>
                    <td class="txt"><button type="button" class="link">{c.name}</button> <small>{p.cls}{p.qty < 0 ? ' · blankad' : ''}</small></td>
                    <td class="txt">{a.label}</td>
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

      <InstrumentPositions rows={view.instruments.myDerivs} onAction={onAction} title="Optioner, terminer, obligationer och fonder" />
      <h3>Ställning</h3>
      <table class="grid">
        <thead><tr><th class="txt">Spelare</th><th class="num">Förmögenhet</th><th class="num">Kontrollerar</th></tr></thead>
        <tbody>
          {[...view.players].sort((a, b) => b.netWorthSEK - a.netWorthSEK).map((p) => (
            <tr class={p.id === meOf(view) ? 'me' : ''}><td class="txt"><span class="swatch" style={{ background: p.color }} /> {p.name}{p.style ? <small> {p.style}</small> : null}</td><td class="num">{kr(p.netWorthSEK)}</td><td class="num">{smallShare(p.controlShare)} av börsvärdet</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
