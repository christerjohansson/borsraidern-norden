import { useState } from 'preact/hooks';
import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { ROBOT_PRICE, ROBOT_FEE, STRATEGY_NAMES, type RobotStrategy } from '../engine/robot';
import { kr, pct } from './format';
import { Explain } from './Explain';

const ABOUT: Record<RobotStrategy, string> = {
  trend: 'Köper aktier vars kurs går över sitt 50-dagarssnitt och säljer när kursen faller under.',
  varde: 'Köper aktier med minst 20 % uppsida mot verkligt värde och säljer när uppsidan är borta.',
  balans: 'Håller 60 % i Norden Index och 40 % i Nordisk Räntefond och balanserar om varje kvartal.',
};

/** Handelsroboten i holdingbolaget: köp, inställningar och månadsresultat. */
export function RobotPanel({ view, onAction }: { view: WorldView; onAction: (a: Action) => void }) {
  const h = view.myAccounts.find((a) => a.type === 'HOLDING');
  const r = view.robot;
  const [strategy, setStrategy] = useState<RobotStrategy>(r?.strategy ?? 'trend');
  const [share, setShare] = useState(Math.round((r?.cashShare ?? 0.5) * 100));
  const [stop, setStop] = useState(Math.round((r?.stopLoss ?? 0.15) * 100));
  if (!h) return null;
  const fields = (
    <div class="field-row">
      <label class="field"><span>Strategi</span>
        <select aria-label="Strategi" value={strategy} onChange={(e) => setStrategy((e.target as HTMLSelectElement).value as RobotStrategy)}>
          {(Object.keys(STRATEGY_NAMES) as RobotStrategy[]).map((k) => <option value={k}>{STRATEGY_NAMES[k]}</option>)}
        </select>
      </label>
      <label class="field"><span>Andel av kassan (%)</span><input aria-label="Andel av kassan (%)" type="number" min={10} max={100} step={5} value={share} onInput={(e) => setShare(Number((e.target as HTMLInputElement).value))} /></label>
      <label class="field"><span><Explain term="stoppforlust">Stoppförlust</Explain> (%)</span><input aria-label="Stoppförlust (%)" type="number" min={5} max={50} step={1} value={stop} onInput={(e) => setStop(Number((e.target as HTMLInputElement).value))} /></label>
    </div>
  );
  const about = <p class="hint">{ABOUT[strategy]} Roboten handlar var femte börsdag, högst fem affärer åt gången, högst 10 % av robotkapitalet i ett bolag, aldrig 5 % eller mer av ett bolag och aldrig blankning.</p>;
  if (!r) {
    return (
      <section class="robot" aria-label="Handelsrobot">
        <h3><Explain term="handelsrobot">Handelsrobot</Explain></h3>
        <p class="hint">Holdingbolaget kan köpa en robot som handlar inom gränser du ställer in. Den kostar {kr(ROBOT_PRICE)} och {kr(ROBOT_FEE)} per år.</p>
        {fields}
        {about}
        <button type="button" class="primary" onClick={() => onAction({ type: 'robot', op: 'buy', strategy, cashShare: share / 100, stopLoss: stop / 100 })}>Köp roboten</button>
      </section>
    );
  }
  return (
    <section class="robot" aria-label="Handelsrobot">
      <h3>Handelsrobot: <span>{r.strategyName}</span> <small>{r.active ? 'aktiv' : 'avstängd'}</small></h3>
      <p class="account-value">{kr(r.valueSEK)}</p>
      <p class="hint">Robotkapital {kr(r.capitalSEK)}. Sedan start {pct(r.returnPct)} mot {pct(r.indexPct)} för Nordenindex. Avgifter hittills {kr(r.feesPaidSEK)}.</p>
      {r.trades.length > 0 && (
        <table class="grid">
          <thead><tr><th class="txt">Dag</th><th class="txt">Värdepapper</th><th class="num">Antal</th><th class="num">Belopp</th><th class="txt">Skäl</th></tr></thead>
          <tbody>{r.trades.map((t) => <tr><td class="txt">{t.day}</td><td class="txt">{t.name}</td><td class="num">{t.qty.toLocaleString('sv-SE')}</td><td class="num">{kr(t.valueSEK)}</td><td class="txt">{t.reason}</td></tr>)}</tbody>
        </table>
      )}
      {fields}
      {about}
      <div class="field-row">
        <button type="button" onClick={() => onAction({ type: 'robot', op: 'settings', strategy, cashShare: share / 100, stopLoss: stop / 100 })}>{r.active ? 'Spara inställningarna' : 'Starta roboten igen'}</button>
        {r.active && <button type="button" onClick={() => onAction({ type: 'robot', op: 'stop' })}>Stäng av roboten</button>}
      </div>
    </section>
  );
}
