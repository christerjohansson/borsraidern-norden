import { useState } from 'preact/hooks';
import type { CorpOp } from '../engine/corporate';
import type { Action } from '../engine/types';
import type { BoardroomRow, WorldView } from '../worker/protocol';
import { big, kr, num, share, meOf } from './format';
import { Explain } from './Explain';

/** Kapitalmarknadsåtgärder i styrelserummet: VD-roll, emissioner, avknoppning, likvidation, notering, dolda reserver och råvarulager. */
export function CeoPanel({ b, view, op, onAction }: { b: BoardroomRow; view: WorldView; op: (o: CorpOp) => void; onAction: (a: Action) => void }) {
  const cur = b.currency;
  const [salary, setSalary] = useState(3_000_000), [bonus, setBonus] = useState(1), [opts, setOpts] = useState(1);
  const [emAmount, setEmAmount] = useState(Math.round(b.revenue * 0.05)), [discount, setDiscount] = useState(25);
  const [spinShare, setSpinShare] = useState(0.2), [spinName, setSpinName] = useState(`${b.name.split(' ')[0]} Ventures`);
  const [relist, setRelist] = useState(0.3), [hidden, setHidden] = useState(Math.round(b.hiddenPct * 100 * 10) / 10);
  const [phyQty, setPhyQty] = useState(10);
  const invest = b.investAccountId ? view.myAccounts.find((a) => a.id === b.investAccountId) : undefined;
  const canPhysical = b.sector !== 'bank' && b.sector !== 'forsakring';
  return (
    <section class="ceopanel">
      {b.antitrustReview && <p class="error" role="alert">Konkurrensverket utreder köpet av bolaget. Styrelseåtgärder är spärrade tills beslutet kommit.</p>}
      <h3><Explain term="vd_roll">Du som VD</Explain></h3>
      {b.ceoIsPlayer ? (
        <p>Du är VD i {b.name}. Lön {kr(b.ceoPay?.salarySEK ?? 0)} per år, bonus {((b.ceoPay?.bonusPct ?? 0) * 100).toFixed(1).replace('.', ',')} % av resultatförbättringen. Din VD-skicklighet: {view.capital.ceoSkill.toFixed(1).replace('.', ',')}.</p>
      ) : (
        <>
          <div class="field-row">
            <label class="field"><span>Årslön (kr)</span><input type="number" step={100000} value={salary} onInput={(e) => setSalary(Number((e.target as HTMLInputElement).value))} /></label>
            <label class="field"><span>Bonus: {bonus} % av resultatförbättringen</span><input type="range" min={0} max={5} step={0.5} value={bonus} aria-label="Bonus (% av resultatförbättringen)" onInput={(e) => setBonus(Number((e.target as HTMLInputElement).value))} /></label>
            <label class="field"><span><Explain term="personaloptioner">Personaloptioner</Explain>: {opts} % av aktierna</span><input type="range" min={0} max={3} step={0.5} value={opts} aria-label="Personaloptioner (% av aktierna)" onInput={(e) => setOpts(Number((e.target as HTMLInputElement).value))} /></label>
          </div>
          <button type="button" onClick={() => op({ kind: 'appointSelf', salarySEK: salary, bonusPct: bonus / 100, optionsPct: opts / 100 })}>Utse mig till VD</button>
          <p class="hint">Lönen beskattas som tjänst: 32 % upp till 643 100 kr, 52 % därutöver. Goda år höjer din VD-skicklighet.</p>
        </>
      )}

      <h3><Explain term="nyemission">Nyemission</Explain></h3>
      <div class="field-row">
        <label class="field"><span>Belopp ({cur})</span><input type="number" value={emAmount} onInput={(e) => setEmAmount(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span>Rabatt: {discount} %</span><input type="range" min={5} max={60} step={5} value={discount} aria-label="Teckningsrabatt (%)" onInput={(e) => setDiscount(Number((e.target as HTMLInputElement).value))} /></label>
      </div>
      <div class="actions">
        <button type="button" onClick={() => op({ kind: 'rightsIssue', amountLocal: emAmount, discount: discount / 100 })}>Företrädesemission</button>
        <button type="button" disabled={!b.canDirected} title={b.canDirected ? '' : 'Kräver två tredjedelar av rösterna'} onClick={() => op({ kind: 'directedIssue', amountLocal: emAmount, toAccountId: `${meOf(view)}-af` })}>Riktad emission till mig</button>
      </div>
      <p class="hint">Vid företrädesemission tecknar alla aktieägare sin andel; den som inte har pengar får teckningsrätternas värde. En riktad emission kräver två tredjedelar av rösterna ({share(b.votes)} nu).</p>

      <h3>Struktur</h3>
      <div class="field-row">
        <label class="field"><span><Explain term="avknoppning">Avknoppning</Explain>: {Math.round(spinShare * 100)} % av verksamheten</span><input type="range" min={0.1} max={0.5} step={0.05} value={spinShare} aria-label="Andel att knoppa av" onInput={(e) => setSpinShare(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="field"><span>Det nya bolagets namn</span><input value={spinName} onInput={(e) => setSpinName((e.target as HTMLInputElement).value)} /></label>
      </div>
      <div class="actions wrap">
        <button type="button" onClick={() => op({ kind: 'spinOff', share: spinShare, name: spinName })}>Knoppa av</button>
        {b.own && <p class="hint">Ditt eget bolag noteras under Mitt bolag när det egna kapitalet är minst 250 Mkr.</p>}
        {b.status === 'delisted' && !b.own && <>
          <label class="field"><span>Sälj vid notering: {Math.round(relist * 100)} %</span><input type="range" min={0.1} max={0.5} step={0.05} value={relist} aria-label="Andel att sälja vid noteringen" onInput={(e) => setRelist(Number((e.target as HTMLInputElement).value))} /></label>
          <button type="button" onClick={() => op({ kind: 'relist', share: relist })}>Notera bolaget igen</button>
        </>}
        <button type="button" class="danger" onClick={() => { if (confirm(`Likvidera ${b.name}? Tillgångarna säljs till 85 % av bokfört värde och bolaget upphör.`)) op({ kind: 'liquidate' }); }}><Explain term="likvidation">Likvidera</Explain> bolaget</button>
      </div>

      <h3><Explain term="dolda_reserver">Dolda reserver</Explain></h3>
      <div class="field-row">
        <label class="field"><span>Andel av omsättningen: {hidden} %</span><input type="range" min={0} max={5} step={0.5} value={hidden} aria-label="Dolda reserver (% av omsättningen)" onInput={(e) => setHidden(Number((e.target as HTMLInputElement).value))} /></label>
        <button type="button" onClick={() => op({ kind: 'hiddenReserves', pct: hidden / 100 })}>Spara</button>
      </div>
      <p class="hint">Jämnar ut rapporterna så att kursen svänger mindre, men revisorn kan upptäcka reserverna ({big(b.hiddenReserves)} {cur} nu). Då blir det böter, kursras och sämre karma.</p>

      {canPhysical && invest && (
        <>
          <h3><Explain term="fysiska_ravaror">Råvarulager</Explain></h3>
          <label class="field"><span>Antal kontrakt</span><input type="number" min={1} value={phyQty} onInput={(e) => setPhyQty(Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1)))} /></label>
          <table class="grid">
            <thead><tr><th class="txt">Råvara</th><th class="num">Pris per kontrakt</th><th class="num">Lagring per år</th><th class="num">I lager</th><th></th></tr></thead>
            <tbody>{view.capital.physical.map((p) => (
              <tr><td class="txt">{p.name} <small>({p.enhet})</small></td><td class="num">{kr(p.priceSEK)}</td><td class="num">{share(p.storage, 1)}</td><td class="num">{num(invest.derivs.find((d) => d.key === p.key)?.qty ?? 0)}</td>
                <td class="nowrap"><button type="button" onClick={() => onAction({ type: 'deriv', accountId: invest.id, key: p.key, qty: phyQty })}>Köp</button> <button type="button" onClick={() => onAction({ type: 'deriv', accountId: invest.id, key: p.key, qty: -phyQty })}>Sälj</button></td></tr>
            ))}</tbody>
          </table>
        </>
      )}
    </section>
  );
}
