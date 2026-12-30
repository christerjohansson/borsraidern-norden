import { useEffect, useState } from 'preact/hooks';
import { PlayerMark } from './PlayerMark';
import type { Action } from '../engine/types';
import type { CompanyDetail, CompanyRow, WorldView } from '../worker/protocol';
import { SECTOR_BY_ID } from '../data/sectors';
import { RULES } from '../data/rules';
import { COUNTRY_NAMES, LIST_NAMES, big, pct, price, share, trend, meOf } from './format';
import { PriceChart } from './PriceChart';
import { Valuation } from './Valuation';
import { OrderForm } from './OrderForm';
import { Explain } from './Explain';
import { PropertyPanel } from './PropertyPanel';
import { DirtyTricks } from './DirtyTricks';
/** Kassaflödesvärderingen passar inte banker, försäkringsbolag och investmentbolag, vars värde ligger i balansräkningen. */
const NO_DCF: string[] = ['bank', 'forsakring', 'investmentbolag'];

export function CompanyView({ row, detail, view, onAction, error }: { row: CompanyRow; detail: CompanyDetail | null; view: WorldView; onAction: (a: Action) => void; error?: string }) {
  const c = detail?.company;
  const rules = RULES[row.country];
  const bidAccounts = view.myAccounts.filter((a) => a.type !== 'ISK' && a.type !== 'KF');
  const [bidAcc, setBidAcc] = useState(bidAccounts[0]?.id);
  const af = bidAccounts.find((a) => a.id === bidAcc) ?? bidAccounts[0];
  const pending = view.pendingMandatory.find((p) => p.companyId === row.id);
  const [bidPrice, setBidPrice] = useState(() => Math.round(row.price * 1.35 * 100) / 100);
  const [minAcc, setMinAcc] = useState(0.9);
  const [days, setDays] = useState(20);
  const [lbo, setLbo] = useState(false);
  const [alertKind, setAlertKind] = useState<'över' | 'under'>('över');
  const [alertPrice, setAlertPrice] = useState(() => Math.round(row.price * 1.1 * 100) / 100);
  useEffect(() => { setBidPrice(Math.round(row.price * 1.35 * 100) / 100); }, [row.id]);
  const shares = c ? c.shareClasses.reduce((s, x) => s + x.shares, 0) : 0;
  const me = detail?.owners.find((o) => o.id === meOf(view));
  const bidCostSEK = (shares * (1 - (me?.capital ?? 0))) * bidPrice * row.fxToSEK;

  return (
    <article class="company">
      <header>
        <h2>{row.name}{row.fictional && <span class="tag tag-fiktiv">påhittat bolag</span>}</h2>
        <div class="watch-row">
          <button type="button" aria-pressed={row.watched} onClick={() => onAction({ type: 'watch', companyId: row.id, on: !row.watched })}>{row.watched ? '★ Bevakas' : '☆ Bevaka'}</button>
          <label class="field-inline">Larma när kursen går
            <select aria-label="Larmriktning" value={alertKind} onChange={(e) => setAlertKind((e.target as HTMLSelectElement).value as 'över' | 'under')}><option value="över">över</option><option value="under">under</option></select>
            <input type="number" aria-label="Larmnivå" step="0.01" value={alertPrice} onInput={(e) => setAlertPrice(Number((e.target as HTMLInputElement).value))} /> {row.currency}
          </label>
          <button type="button" onClick={() => onAction({ type: 'alert', companyId: row.id, kind: alertKind, price: alertPrice })}>Sätt larm</button>
          {view.watch.alerts.filter((a) => a.companyId === row.id).map((a) => <span class="tag">{a.kind} {price(a.price)} <button type="button" class="link" aria-label="Ta bort larmet" onClick={() => onAction({ type: 'removeAlert', id: a.id })}>×</button></span>)}
        </div>
        <p class="meta">{row.ticker} · {COUNTRY_NAMES[row.country]} · {LIST_NAMES[row.list]} · {SECTOR_BY_ID[row.sector].namn} · <span class={`quality q-${row.dataQuality}`}>data: {row.dataQuality}</span></p>
        <p class="quote"><span class="big-price">{price(row.price)}</span> {row.currency} <span class={trend(row.change1d)}>{pct(row.change1d)}</span> idag · <span class={trend(row.change1y)}>{pct(row.change1y, 0)}</span> på ett år</p>
        {row.status !== 'listed' && <p class="notice">{row.status === 'delisted' ? 'Bolaget är avnoterat och handlas inte längre.' : 'Bolaget har gått i konkurs.'}</p>}
        {row.controllerId && <p class="notice">Kontrolleras av {view.players.find((p) => p.id === row.controllerId)?.name ?? row.controllerId}.</p>}
        {row.pendingReportDay !== undefined && <p class="hint">Kvartalsrapporten publiceras om {row.pendingReportDay - view.day} börsdagar.</p>}
      </header>

      {detail && <PriceChart data={detail.history} label={`Kursutveckling för ${row.name}`} />}
      {detail && detail.valuation.revenue > 0 && !NO_DCF.includes(row.sector) && <Valuation key={row.id} base={detail.valuation} price={row.price} currency={row.currency} />}

      {c && (
        <dl class="keyfigs">
          <div><dt><Explain term="borsvarde">Börsvärde</Explain></dt><dd>{big(row.marketCapSEK)} kr</dd></div>
          <div><dt>Omsättning (12 mån)</dt><dd>{big(c.ttmRevenue)} {row.currency}</dd></div>
          <div><dt><Explain term="ebit">Rörelseresultat</Explain></dt><dd>{big(c.ttmEbit)} {row.currency}</dd></div>
          <div><dt><Explain term="nettoskuld">Nettoskuld</Explain></dt><dd>{big(c.debt - c.cash)} {row.currency}</dd></div>
          <div><dt><Explain term="pe">P/E</Explain></dt><dd>{row.pe === null ? '–' : row.pe.toFixed(1).replace('.', ',')}</dd></div>
          <div><dt><Explain term="evebit">EV/EBIT</Explain></dt><dd>{row.evEbit === null ? '–' : row.evEbit.toFixed(1).replace('.', ',')}</dd></div>
          <div><dt><Explain term="direktavkastning">Direktavkastning</Explain></dt><dd>{row.yieldPct.toFixed(1).replace('.', ',')} %</dd></div>
          <div><dt><Explain term="verkligt-varde">Verkligt värde</Explain></dt><dd>{price(detail!.fairValue)} {row.currency}</dd></div>
        </dl>
      )}

      {detail?.property && <PropertyPanel p={detail.property} currency={row.currency} />}

      {detail && (
        <section>
          <h3>Vem äger vad</h3>
          <table class="grid owners">
            <thead><tr><th class="txt">Ägare</th><th class="num">Kapital</th><th class="num">Röster</th></tr></thead>
            <tbody>
              {detail.owners.map((o) => (
                <tr><td class="txt"><PlayerMark name={o.name} color={o.color} /> {o.name}</td><td class="num">{share(o.capital)}</td><td class="num">{share(o.votes)}</td></tr>
              ))}
            </tbody>
          </table>
          <p class="hint">Aktieslag: {c?.shareClasses.map((s) => `${s.cls} ${s.votesPerShare} röst${s.votesPerShare === 1 ? '' : 'er'}${s.listed ? '' : ' (onoterad)'}`).join(', ')}. Budplikt i {COUNTRY_NAMES[row.country]} vid {rules.mandatoryBidThresholds.map((t) => share(t, t === 1 / 3 ? 1 : 0)).join(', ')} av rösterna.</p>
        </section>
      )}

      {row.status === 'listed' && (
        <section>
          <h3>Handla</h3>
          <OrderForm company={row} accounts={view.myAccounts} onOrder={onAction} error={error} />
        </section>
      )}

      {row.status === 'listed' && !view.config.saver && (
        <section class="bid">
          <h3>Lägg <Explain term="uppkopserbjudande">uppköpsbud</Explain></h3>
          {pending && <p class="notice">Du har <Explain term="budplikt">budplikt</Explain> i bolaget till dag {pending.deadline}. Budet blir ett villkorslöst budpliktsbud.</p>}
          <div class="field-row">
            {bidAccounts.length > 1 && (
              <label class="field"><span>Budgivare</span>
                <select value={bidAcc} onChange={(e) => setBidAcc((e.target as HTMLSelectElement).value)}>{bidAccounts.map((a) => <option value={a.id}>{a.label}</option>)}</select>
              </label>
            )}
            <label class="field"><span>Pris per aktie ({row.currency})</span><input type="number" step="0.01" value={bidPrice} onInput={(e) => setBidPrice(Number((e.target as HTMLInputElement).value))} /></label>
            {!pending && (
              <label class="field"><span><Explain term="acceptansniva">Acceptansvillkor</Explain></span>
                <select value={minAcc} onChange={(e) => setMinAcc(Number((e.target as HTMLSelectElement).value))}>
                  <option value={0.5}>Över 50 %</option><option value={2 / 3}>Över två tredjedelar</option><option value={0.9}>Över 90 % (tvångsinlösen)</option>
                </select>
              </label>
            )}
            <label class="field"><span><Explain term="acceptfrist">Acceptfrist</Explain></span>
              <select value={days} onChange={(e) => setDays(Number((e.target as HTMLSelectElement).value))}>
                {[15, 20, 30, 40, 50].map((d) => <option value={d}>{d} börsdagar</option>)}
              </select>
            </label>
          </div>
          <label class="check"><input type="checkbox" checked={lbo} onChange={() => setLbo(!lbo)} /> Finansiera med <Explain term="lbo">förvärvslån (LBO)</Explain> – högst 5 × bolagets rörelseresultat</label>
          <p class="order-est"><Explain term="budpremie">Premie</Explain> {pct(bidPrice / row.price - 1, 0)} mot dagens kurs. Kan kosta upp till {big(bidCostSEK)} kr – kontot har {big(af.cashSEK)} kr.</p>
          <div class="actions">
            <button type="button" class="primary" onClick={() => onAction({ type: 'offer', offer: { bidder: af.ownerId, accountId: af.id, companyId: row.id, pricePerShare: bidPrice, consideration: 'kontant', minAcceptance: pending ? 0 : minAcc, durationDays: days, financing: lbo ? 'lbo' : 'kassa' } })}>Lägg bud</button>
            {me && me.votes > 0.9 && me.capital > 0.9 && <button type="button" onClick={() => onAction({ type: 'squeezeOut', owner: meOf(view), companyId: row.id })}>Påkalla tvångsinlösen</button>}
          </div>
        </section>
      )}

      {row.status === 'listed' && !view.config.saver && row.controllerId !== meOf(view) && <DirtyTricks row={row} onAction={onAction} />}
    </article>
  );
}
