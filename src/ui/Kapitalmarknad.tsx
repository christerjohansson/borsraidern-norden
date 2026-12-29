import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { big, kr, num, price, share, meOf } from './format';
import { Explain } from './Explain';

const CASE: Record<string, string> = { utreds: 'Utreds', godkänt: 'Godkänt', villkor: 'Godkänt med villkor', förbud: 'Förbjudet' };

export function Kapitalmarknad({ view, onAction, error }: { view: WorldView; onAction: (a: Action) => void; error?: string }) {
  const cap = view.capital;
  const [acc, setAcc] = useState(`${meOf(view)}-af`);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [amount, setAmount] = useState<Record<string, number>>({});
  const accounts = view.myAccounts.filter((a) => a.type === 'AF' || a.type === 'ISK');
  const open = cap.ipos.filter((i) => i.status === 'öppen');
  return (
    <section class="kapital">
      <h2>Kapitalmarknad</h2>
      {error && <p class="error" role="alert">{error}</p>}

      <h3><Explain term="borsintroduktion">Börsintroduktioner</Explain></h3>
      {open.length === 0 ? <p class="empty">Inga börsintroduktioner pågår just nu. De annonseras i Börsposten.</p> : (
        <>
          <label class="field"><span>Konto för teckning</span><select value={acc} onChange={(e) => setAcc((e.target as HTMLSelectElement).value)}>{accounts.map((a) => <option value={a.id}>{a.label}</option>)}</select></label>
          <table class="grid">
            <thead><tr><th class="txt">Bolag</th><th class="num">Teckningskurs</th><th class="num">Erbjudna aktier</th><th class="txt">Sista dag</th><th class="num">Du har tecknat</th><th class="num">Antal</th><th></th></tr></thead>
            <tbody>{open.map((i) => (
              <tr>
                <td class="txt">{i.companyName}</td><td class="num">{price(i.priceLocal)} {i.currency}</td><td class="num">{num(i.sharesOffered)}</td><td class="txt">{i.closeLabel}</td><td class="num">{num(i.mySubscribed)}</td>
                <td class="num"><input type="number" min={1} value={qty[i.id] ?? 1000} aria-label={`Antal aktier att teckna i ${i.companyName}`} onInput={(e) => setQty({ ...qty, [i.id]: Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1)) })} /></td>
                <td><button type="button" onClick={() => onAction({ type: 'subscribe', ipoId: i.id, accountId: acc, qty: qty[i.id] ?? 1000 })}>Teckna</button></td>
              </tr>
            ))}</tbody>
          </table>
          <p class="hint">Pengarna reserveras när du tecknar. Blir erbjudandet övertecknat får du en del och resten betalas tillbaka. Första handelsdagen kan kursen stiga eller falla.</p>
        </>
      )}

      <h3><Explain term="startup">Startups</Explain> och <Explain term="riskkapital">riskkapital</Explain></h3>
      <table class="grid">
        <thead><tr><th class="txt">Bolag</th><th class="txt">Fas</th><th class="num">Värdering</th><th class="num">Din andel</th><th class="txt">Runda</th><th></th></tr></thead>
        <tbody>{cap.startups.map((s) => (
          <tr>
            <td class="txt">{s.name} <small>{s.country}</small></td><td class="txt">{s.status === 'aktiv' ? s.stage : s.status === 'konkurs' ? 'Konkurs' : 'Noterad'}</td>
            <td class="num">{big(s.valuationSEK)} kr</td><td class="num">{s.myShare ? `${share(s.myShare, 2)} (${big(s.myValueSEK)} kr)` : '–'}</td>
            <td class="txt">{s.round ? `${s.round.stage} · ${big(s.round.remainingSEK)} kr kvar` : '–'}</td>
            <td class="nowrap">{s.round && <><input type="number" min={100000} step={100000} value={amount[s.id] ?? 1_000_000} aria-label={`Belopp att investera i ${s.name}`} onInput={(e) => setAmount({ ...amount, [s.id]: Number((e.target as HTMLInputElement).value) })} /> <button type="button" onClick={() => onAction({ type: 'invest', startupId: s.id, amountSEK: amount[s.id] ?? 1_000_000 })}>Investera</button></>}</td>
          </tr>
        ))}</tbody>
      </table>
      <p class="hint">Investeringar görs från AF-kontot och kan inte säljas förrän bolaget noteras. Många startups misslyckas – några blir mycket värda.</p>

      {cap.cases.length > 0 && (
        <>
          <h3><Explain term="konkurrensprovning">Konkurrensverket</Explain></h3>
          <table class="grid">
            <thead><tr><th class="txt">Affär</th><th class="num">Andel av branschen</th><th class="txt">Status</th></tr></thead>
            <tbody>{cap.cases.map((c) => <tr><td class="txt">{c.bidderName} köper {c.companyName}</td><td class="num">{share(c.share, 0)}</td><td class="txt">{CASE[c.status]}{c.status === 'utreds' ? ` (beslut dag ${c.decisionDay})` : ''}</td></tr>)}</tbody>
          </table>
        </>
      )}

      <h3><Explain term="karma">Rykte</Explain></h3>
      <p>Din karma är <strong>{cap.karma}</strong> av ±100.{cap.banUntilDay !== undefined && <strong class="ned"> Du har näringsförbud till dag {cap.banUntilDay}.</strong>} Låg karma gör aktieägare mindre benägna att sälja till dig och banker mindre villiga att låna ut.</p>
      <p class="hint">Kryptovalutor finns under Derivat. Nettovärdet av dina startupandelar ingår i din förmögenhet ({kr(cap.startups.reduce((s, x) => s + x.myValueSEK, 0))}).</p>
    </section>
  );
}
