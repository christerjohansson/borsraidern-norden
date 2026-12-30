import { useState } from 'preact/hooks';
import type { WorldView } from '../worker/protocol';
import { kr, share } from './format';
import { Explain } from './Explain';

/** Ägarkartan: vem som styr vad, kontrollkedjor uppåt och innehav nedåt. */
export function Agarkarta({ view, onSelect }: { view: WorldView; onSelect: (id: string) => void }) {
  const { rows, spheres } = view.ownership;
  const [sel, setSel] = useState<string | undefined>(rows[0]?.companyId);
  const row = rows.find((r) => r.companyId === sel);
  return (
    <section class="agarkarta">
      <div class="ak-cols">
        <div class="ak-list">
          <h3>Ägarsfärer</h3>
          {spheres.length === 0 ? <p class="empty">Ingen spelare styr något bolag än. Med över halva rösterna, eller som vald ordförande med minst 20 %, styr du ett bolag.</p> : spheres.map((s) => (
            <div class="ak-sphere">
              <h4>{s.name}</h4>
              <ul>{s.companies.map((c) => <li style={{ paddingInlineStart: `${(c.depth - 1) * 1.1}rem` }}><button type="button" class="link" aria-pressed={sel === c.companyId} onClick={() => setSel(c.companyId)}>{c.name}</button></li>)}</ul>
            </div>
          ))}
          <h3>Bolag med större ägare</h3>
          {rows.length === 0 ? <p class="empty">Inga spelare äger 5 % eller mer i något bolag.</p> : (
            <ul class="ak-companies">{rows.map((r) => <li><button type="button" class="link" aria-pressed={sel === r.companyId} onClick={() => setSel(r.companyId)}>{r.name}</button></li>)}</ul>
          )}
        </div>
        <div class="ak-detail">
          {!row ? <p class="empty">Välj ett bolag till vänster.</p> : (
            <>
              <h3>{row.name}</h3>
              <p>
                {row.chain.length ? <>Kontrollkedja uppåt: <strong>{[row.name, ...row.chain].join(' ← ')}</strong>.</> : 'Ingen kontrollägare.'}
                {row.chair ? <> Vald <Explain term="styrelseordforande">ordförande</Explain>: {row.chair}.</> : null}
              </p>
              <h4>Större ägare</h4>
              {row.owners.length === 0 ? <p class="empty">Inga spelare äger 5 % eller mer.</p> : (
                <table class="grid">
                  <thead><tr><th class="txt">Ägare</th><th class="num">Röster</th><th class="num">Kapital</th></tr></thead>
                  <tbody>{row.owners.map((o) => <tr><td class="txt">{o.name}</td><td class="num">{share(o.votes)}</td><td class="num">{share(o.capital)}</td></tr>)}</tbody>
                </table>
              )}
              <p class="hint">Röster och kapital skiljer sig när bolaget har <Explain term="ab-aktie">A- och B-aktier</Explain>: A-aktierna har fler röster per aktie.</p>
              {row.holdings.length > 0 && (
                <>
                  <h4>Innehav nedåt</h4>
                  <table class="grid">
                    <thead><tr><th class="txt">Bolag</th><th class="num">Röster</th><th class="num">Kapital</th></tr></thead>
                    <tbody>{row.holdings.map((x) => <tr><td class="txt"><button type="button" class="link" onClick={() => setSel(x.companyId)}>{x.name}</button></td><td class="num">{share(x.votes)}</td><td class="num">{share(x.capital)}</td></tr>)}</tbody>
                  </table>
                </>
              )}
              {row.substansSEK !== undefined && row.discount !== undefined && (
                <p><Explain term="substansrabatt">{row.discount >= 0 ? 'Substansrabatt' : 'Substanspremie'}</Explain>: {share(Math.abs(row.discount))}. Substansvärde {kr(row.substansSEK)}, börsvärde {kr(row.marketCapSEK)}.</p>
              )}
              <button type="button" onClick={() => onSelect(row.companyId)}>Öppna {row.name}</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
