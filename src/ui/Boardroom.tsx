import { useEffect, useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { CorpOp } from '../engine/corporate';
import type { WorldView } from '../worker/protocol';
import { big, pct, share, trend, meOf } from './format';
import { Explain } from './Explain';
import { BankPanel } from './BankPanel';
import { CeoPanel } from './CeoPanel';

const HEDGEABLE = ['olja', 'ravaror', 'energi', 'livsmedel', 'sjofart', 'transport'];

export function Boardroom({ view, onAction, error }: { view: WorldView; onAction: (a: Action) => void; error?: string }) {
  const rows = view.boardroom;
  const [id, setId] = useState(rows[0]?.companyId);
  const b = rows.find((r) => r.companyId === id) ?? rows[0];
  const [payout, setPayout] = useState(50), [rd, setRd] = useState(0), [mk, setMk] = useState(0);
  const [amount, setAmount] = useState(0), [perShare, setPerShare] = useState(1), [divest, setDivest] = useState(0.2);
  const [hedge, setHedge] = useState(0), [years, setYears] = useState<3 | 5 | 7>(5), [conv, setConv] = useState(false);
  const [mergeId, setMergeId] = useState(''), [mergePrem, setMergePrem] = useState(25);
  const [fixShare, setFixShare] = useState(50), [fixYears, setFixYears] = useState<2 | 5 | 10>(5), [sellShare, setSellShare] = useState(0.1);
  useEffect(() => {
    if (!b) return;
    setAmount(Math.round(b.revenue * 0.02)); setPerShare(Math.max(0.5, Math.round((b.cash * 0.1) / b.shares * 100) / 100));
  }, [b?.companyId]);
  // Reglagen följer bolagets policy, även när autopiloten ändrar den.
  useEffect(() => {
    if (!b) return;
    setPayout(Math.round(b.policy.payoutRatio * 100)); setRd(+(b.policy.rdPct * 100).toFixed(1)); setMk(+(b.policy.marketingPct * 100).toFixed(1));
    setHedge(Math.round((b.policy.hedge ?? 0) * 100));
    setFixShare(Math.round(b.fixedShare * 100));
  }, [b?.companyId, b?.policy.payoutRatio, b?.policy.rdPct, b?.policy.marketingPct, b?.policy.hedge, b?.fixedShare]);
  if (!b) return <p class="empty">Du kontrollerar inga bolag. Ta över ett bolag med mer än 50 % av rösterna, eller bli vald till ordförande på årsstämman, för att öppna styrelserummet.</p>;
  const op = (o: CorpOp) => onAction({ type: 'corp', actor: meOf(view), companyId: b.companyId, op: o });
  const cur = b.currency;
  const deltaCost = ((rd - b.policy.rdPct * 100) + (mk - b.policy.marketingPct * 100)) / 100 * b.revenue;

  return (
    <section class="boardroom">
      <h2><Explain term="styrelserum">Styrelserum</Explain></h2>
      {rows.length > 1 && (
        <label class="field"><span>Bolag</span>
          <select value={b.companyId} onChange={(e) => setId((e.target as HTMLSelectElement).value)}>{rows.map((r) => <option value={r.companyId}>{r.name}</option>)}</select>
        </label>
      )}
      <h3>{b.name} <small>{share(b.votes)} av rösterna · VD {b.ceo.name}{b.status === 'delisted' ? ' · avnoterat' : ''}</small></h3>
      <dl class="keyfigs">
        <div><dt>Omsättning</dt><dd>{big(b.revenue)} {cur}</dd></div>
        <div><dt>Rörelseresultat</dt><dd>{big(b.ebit)} {cur}</dd></div>
        <div><dt>Marginal</dt><dd class={trend(b.margin)}>{pct(b.margin)}</dd></div>
        <div><dt>Kassa</dt><dd>{big(b.cash)} {cur}</dd></div>
        <div><dt>Skuld</dt><dd>{big(b.debt)} {cur}</dd></div>
        <div><dt><Explain term="kovenant">Låneutrymme</Explain></dt><dd>{big(b.covenantRoom)} {cur}</dd></div>
        <div><dt><Explain term="investeringskonto">Investeringskonto</Explain></dt><dd>{big(b.investValueLocal)} {cur}</dd></div>
        <div><dt>Omstrukturering</dt><dd>{b.restructuring ? `+${(b.restructuring.marginGain * 100).toFixed(1)} pe från dag ${b.restructuring.startsDay}` : '–'}</dd></div>
      </dl>
      {error && <p class="error" role="alert">{error}</p>}

      <h3>Budget och utdelning</h3>
      <div class="sliders">
        <label class="field"><span><Explain term="utdelningsandel">Utdelningsandel</Explain>: {payout} %</span><input type="range" min={0} max={100} value={payout} aria-label="Utdelningsandel (% av vinsten)" onInput={(e) => setPayout(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span><Explain term="fou">FoU</Explain>: {rd} % (normal {(b.baseRd * 100).toFixed(1)} %)</span><input type="range" min={0} max={30} step={0.5} value={rd} aria-label="FoU-budget (% av omsättningen)" onInput={(e) => setRd(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span><Explain term="marknadsforing">Marknadsföring</Explain>: {mk} % (normal {(b.baseMarketing * 100).toFixed(1)} %)</span><input type="range" min={0} max={30} step={0.5} value={mk} aria-label="Marknadsföringsbudget (% av omsättningen)" onInput={(e) => setMk(Number((e.target as HTMLInputElement).value))} /></label>
      </div>
      <p class="order-est">Rörelseresultatet ändras med {big(-deltaCost)} {cur} per år direkt. {deltaCost < 0 ? 'Lägre budgetar ger lägre tillväxt om några år.' : deltaCost > 0 ? 'Högre budgetar ger högre tillväxt med eftersläpning.' : ''}</p>
      <div class="actions">
        <button type="button" class="primary" onClick={() => { op({ kind: 'dividendPolicy', payoutRatio: payout / 100 }); op({ kind: 'rdBudget', pct: rd / 100 }); op({ kind: 'marketingBudget', pct: mk / 100 }); }}>Spara budgetar</button>
        <label class="check"><input type="checkbox" checked={b.policy.autopilot} onChange={() => op({ kind: 'autopilot', on: !b.policy.autopilot })} /> <Explain term="autopilot">Autopilot</Explain></label>
      </div>

      <h3>Åtgärder</h3>
      <div class="field-row">
        <label class="field"><span>Belopp ({cur})</span><input type="number" value={amount} onInput={(e) => setAmount(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span>Per aktie ({cur})</span><input type="number" step="0.01" value={perShare} onInput={(e) => setPerShare(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span>Andel att avyttra</span>
          <select value={divest} onChange={(e) => setDivest(Number((e.target as HTMLSelectElement).value))}>{[0.1, 0.2, 0.3, 0.4, 0.5].map((v) => <option value={v}>{v * 100} %</option>)}</select>
        </label>
      </div>
      <div class="actions wrap">
        <button type="button" onClick={() => op({ kind: 'extraDividend', perShare })}><Explain term="extrautdelning">Extrautdelning</Explain> per aktie</button>
        <button type="button" onClick={() => op({ kind: 'buyback', amountLocal: amount })}><Explain term="aterkop">Återköp</Explain> för beloppet</button>
        <button type="button" onClick={() => op({ kind: 'borrow', amountLocal: amount })}>Låna beloppet</button>
        <button type="button" onClick={() => op({ kind: 'repay', amountLocal: amount })}>Amortera beloppet</button>
        <button type="button" onClick={() => op({ kind: 'fundInvest', amountLocal: amount })}>Till investeringskontot</button>
        <button type="button" onClick={() => op({ kind: 'withdrawInvest', amountLocal: amount })}>Från investeringskontot</button>
        <button type="button" onClick={() => op({ kind: 'divest', share: divest })}><Explain term="avyttring">Avyttra</Explain> verksamhet</button>
      </div>
      <div class="actions wrap">
        <button type="button" onClick={() => op({ kind: 'costProgram', size: 'liten' })}>Litet <Explain term="kostnadsprogram">kostnadsprogram</Explain></button>
        <button type="button" onClick={() => op({ kind: 'costProgram', size: 'stor' })}>Stort kostnadsprogram</button>
        <button type="button" onClick={() => op({ kind: 'replaceCeo', style: 'intern' })}>Byt <Explain term="vd">VD</Explain> (internt)</button>
        <button type="button" onClick={() => op({ kind: 'replaceCeo', style: 'stjärna' })}>Rekrytera stjärn-VD</button>
      </div>
      {b.subsidiaries.length > 0 && (
        <>
          <h3><Explain term="sakutdelning">Dela ut aktier till ägarna</Explain></h3>
          <ul class="bond-list">
            {b.subsidiaries.map((x) => (
              <li>{x.name} ({x.listed ? 'noterat' : 'onoterat'}){' '}
                <button type="button" onClick={() => op({ kind: 'distributeShares', subsidiaryId: x.companyId })}>Dela ut aktierna i {x.name}{x.listed ? '' : ' och notera bolaget'}</button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3><Explain term="fusion">Fusion</Explain></h3>
      {(() => {
        const me = view.companies.find((c) => c.id === b.companyId);
        const targets = view.companies.filter((c) => c.status === 'listed' && c.id !== b.companyId).sort((x, y) => x.name.localeCompare(y.name, 'sv'));
        const t = targets.find((c) => c.id === mergeId);
        const ratio = me && t ? (t.price * t.fxToSEK * (1 + mergePrem / 100)) / (me.price * me.fxToSEK) : 0;
        return (
          <div class="field-row">
            <label class="field"><span>Slå ihop med</span>
              <select value={mergeId} onChange={(e) => setMergeId((e.target as HTMLSelectElement).value)} aria-label="Målbolag för fusion">
                <option value="">Välj bolag</option>
                {targets.map((c) => <option value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label class="field"><span>Premie till målbolagets ägare: {mergePrem} %</span><input type="range" min={0} max={80} step={5} value={mergePrem} aria-label="Premie (%)" onInput={(e) => setMergePrem(Number((e.target as HTMLInputElement).value))} /></label>
            <button type="button" disabled={!t} onClick={() => t && op({ kind: 'merge', targetId: t.id, ratio })}>
              {t ? `Föreslå fusion: ${ratio.toFixed(3).replace('.', ',')} aktier i ${b.name} per aktie i ${t.name}` : 'Föreslå fusion'}
            </button>
            <p class="hint">Stämman i målbolaget måste säga ja med två tredjedelar av rösterna. Ägarna i målbolaget får nya aktier i {b.name}, så din andel späds ut.</p>
          </div>
        );
      })()}
      <h3><Explain term="obligation">Obligationer</Explain> och säkring</h3>
      <div class="field-row">
        <label class="field"><span>Löptid</span><select value={years} onChange={(e) => setYears(Number((e.target as HTMLSelectElement).value) as 3 | 5 | 7)}>{[3, 5, 7].map((y) => <option value={y}>{y} år</option>)}</select></label>
        <label class="check"><input type="checkbox" checked={conv} onChange={() => setConv(!conv)} /> <Explain term="konvertibel">Konvertibel</Explain></label>
        <button type="button" onClick={() => op({ kind: 'issueBond', amountLocal: amount, years, convertible: conv })}>Ge ut {conv ? 'konvertibler' : 'obligationer'} för beloppet</button>
      </div>
      {b.bonds.length > 0 && (
        <ul class="bond-list">
          {b.bonds.map((x) => (
            <li>
              {x.convertible ? 'Konvertibel' : 'Obligation'} {(x.coupon * 100).toFixed(2).replace('.', ',')} % till dag {x.maturityDay}, {(x.outstanding * 1000 / 1e6).toLocaleString('sv-SE', { maximumFractionDigits: 0 })} Mkr{' '}
              {!x.convertible && x.callableFromDay !== undefined && (view.day >= x.callableFromDay
                ? <button type="button" onClick={() => op({ kind: 'callBond', bondId: x.id })}><Explain term="inlosen">Lös in i förtid</Explain></button>
                : <span class="hint">kan lösas in från dag {x.callableFromDay}</span>)}
            </li>
          ))}
        </ul>
      )}
      {HEDGEABLE.includes(b.sector) && (
        <div class="field-row">
          <label class="field"><span><Explain term="sakring">Säkring</Explain> av råvarupris: {hedge} %</span><input type="range" min={0} max={100} step={10} value={hedge} aria-label="Säkringsandel (%)" onInput={(e) => setHedge(Number((e.target as HTMLInputElement).value))} /></label>
          <button type="button" onClick={() => op({ kind: 'hedge', share: hedge / 100 })}>Spara säkring</button>
        </div>
      )}
      <h3><Explain term="ranteswap">Räntebindning</Explain></h3>
      <div class="field-row">
        <label class="field"><span>Bunden andel av skulden: {fixShare} %</span><input type="range" min={0} max={100} step={10} value={fixShare} aria-label="Bunden andel (%)" onInput={(e) => setFixShare(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span>Löptid</span><select value={fixYears} onChange={(e) => setFixYears(Number((e.target as HTMLSelectElement).value) as 2 | 5 | 10)}>{[2, 5, 10].map((y) => <option value={y}>{y} år</option>)}</select></label>
        <button type="button" onClick={() => op({ kind: 'rateHedge', share: fixShare / 100, years: fixYears })}>Bind räntan</button>
      </div>
      {b.sector === 'fastighet' && (
        <>
          <h3>Fastigheter</h3>
          <div class="field-row">
            <label class="field"><span>Andel att sälja</span>
              <select value={sellShare} onChange={(e) => setSellShare(Number((e.target as HTMLSelectElement).value))}>{[0.05, 0.1, 0.2, 0.3, 0.5].map((v) => <option value={v}>{v * 100} %</option>)}</select>
            </label>
            <button type="button" onClick={() => op({ kind: 'sellProperty', share: sellShare })}>Sälj fastigheter</button>
            <button type="button" onClick={() => op({ kind: 'buyProperty', amountLocal: amount })}>Köp fastigheter för beloppet</button>
          </div>
          <p class="hint">Fastigheter säljs med 5 % rabatt och pengarna amorterar skulden. Köp betalas till hälften med lån.</p>
        </>
      )}
      {b.bank && <BankPanel bank={b.bank} currency={cur} op={op} />}
      <CeoPanel key={b.companyId} b={b} view={view} op={op} onAction={onAction} />
      <p class="hint">Kostnadsprogram kostar nu (<Explain term="las">LAS</Explain>) och förbättrar marginalen efter ett halvår. VD-byte kostar <Explain term="avgangsvederlag">avgångsvederlag</Explain>. Lån begränsas av <Explain term="kovenant">kovenanten</Explain>.</p>
    </section>
  );
}
