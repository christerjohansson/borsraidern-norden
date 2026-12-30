import type { Action } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { pct, share } from './format';

/** Lärande: avkastning mot index, ditt beteende, prestationer, utmaningar och reflektioner. */
export function Larande({ view, onAction }: { view: WorldView; onAction: (a: Action) => void }) {
  const l = view.learning;
  const b = l.behaviour;
  const disposition = b.sells >= 3 && b.pgr > b.plr + 0.1;
  return (
    <section class="larande">
      <h2>Lärande</h2>
      <section class="grade" aria-label="Processbetyg">
        <h3>{l.grade.total === null ? 'Processbetyg: inget att bedöma än' : `Processbetyg: ${l.grade.total} av 100`}</h3>
        <p class="hint">Betyget gäller hur du fattar beslut, inte hur mycket du tjänar.</p>
        <dl class="keyfigs">
          <div><dt>Spridning</dt><dd>{l.grade.diversification ?? 'inga innehav'}</dd></div>
          <div><dt>Risk</dt><dd>{l.grade.risk}</dd></div>
          <div><dt>Regler</dt><dd>{l.grade.rules}</dd></div>
          <div><dt>Reflektion</dt><dd>{l.grade.reflection ?? 'ingen än'}</dd></div>
        </dl>
        {l.grade.patterns.length > 0 && <p>Mönster att fundera på: {l.grade.patterns.join(', ')}.</p>}
      </section>
      {l.activeChain && <p class="notice">Historisk kris pågår: <strong>{l.activeChain.title}</strong> ({l.activeChain.era}). När den är över får du reflektera över dina beslut.</p>}

      <div class="kpis">
        <div class="kpi"><span>Du sedan start</span><strong class={l.sinceStart.me >= 0 ? 'up' : 'ned'}>{pct(l.sinceStart.me)}</strong></div>
        <div class="kpi"><span>NORDENINDEX sedan start</span><strong class={l.sinceStart.index >= 0 ? 'up' : 'ned'}>{pct(l.sinceStart.index)}</strong></div>
        <div class="kpi"><span>Du senaste året</span><strong class={l.lastYear.me >= 0 ? 'up' : 'ned'}>{pct(l.lastYear.me)}</strong></div>
        <div class="kpi"><span>Index senaste året</span><strong class={l.lastYear.index >= 0 ? 'up' : 'ned'}>{pct(l.lastYear.index)}</strong></div>
      </div>

      <h3>Ditt beteende som investerare</h3>
      {b.trades === 0 ? <p class="empty">Gör några affärer så visas mått på hur du fattar beslut.</p> : (
        <dl class="behaviour">
          <div><dt>Affärer</dt><dd>{b.trades} ({b.tradesPerYear.toFixed(0)} per år)</dd></div>
          <div><dt>Sålda vinnare (andel realiserade vinster)</dt><dd>{share(b.pgr)}</dd></div>
          <div><dt>Sålda förlorare (andel realiserade förluster)</dt><dd>{share(b.plr)}</dd></div>
          <div><dt>Köp efter minst 10 % uppgång på 20 dagar</dt><dd>{share(b.chase)}</dd></div>
        </dl>
      )}
      {disposition && <p class="notice">Du säljer vinnare oftare än förlorare. Det kallas dispositionseffekten: många behåller förlustaffärer för länge i hopp om att komma tillbaka till noll.</p>}
      {b.chase > 0.5 && b.buys >= 4 && <p class="notice">Mer än hälften av dina köp görs efter att aktien redan stigit kraftigt. Det kan vara flockbeteende – priset kan redan spegla de goda nyheterna.</p>}

      <h3>Utmaningar</h3>
      <ul class="challenges">
        {l.challenges.map((c) => (
          <li class="challenge">
            <div><strong>{c.title}</strong><p class="hint">{c.text}</p></div>
            {c.status === 'pågår' ? <span class="tag">Pågår, {c.daysLeft} dagar kvar</span>
              : <button type="button" onClick={() => onAction({ type: 'startChallenge', id: c.id })}>{c.status === 'klar' ? 'Klar – spela igen' : c.status === 'misslyckad' ? 'Försök igen' : 'Starta'}</button>}
          </li>
        ))}
      </ul>

      <h3>Prestationer</h3>
      <ul class="achievements">
        {l.achievements.map((a) => <li class={a.unlocked ? 'ach ach-on' : 'ach'}><strong>{a.title}</strong><span>{a.text}</span></li>)}
      </ul>

      <h3>Reflektioner efter kriser</h3>
      {l.reflections.length === 0 ? <p class="empty">Inga kriser har inträffat än.</p> : l.reflections.map((r) => (
        <article class="reflection">
          <h4>{r.title}</h4>
          <p>Du: <strong class={r.me >= 0 ? 'up' : 'ned'}>{pct(r.me)}</strong> · NORDENINDEX: <strong class={r.index >= 0 ? 'up' : 'ned'}>{pct(r.index)}</strong> · {r.trades} affärer</p>
          <p class="hint">{r.lesson}</p>
          {r.answers?.some((x) => x.trim()) && <ol>{r.questions.map((q, i) => <li><em>{q}</em><br />{r.answers?.[i] || '–'}</li>)}</ol>}
        </article>
      ))}
    </section>
  );
}
