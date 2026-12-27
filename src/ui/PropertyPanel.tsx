import type { PropertyView } from '../worker/ratesView';
import { big, share } from './format';
import { Explain } from './Explain';
import { gameDateObj } from '../media/calendar';

const p2 = (v: number) => `${(v * 100).toFixed(2).replace('.', ',')} %`;

/** Fastighetsbolagets nyckeltal: värde, belåning, räntetäckning och förfallostege. */
export function PropertyPanel({ p, currency }: { p: PropertyView; currency: string }) {
  const byYear = new Map<number, number>();
  for (const l of p.ladder) { const y = gameDateObj(l.day).getUTCFullYear(); byYear.set(y, (byYear.get(y) ?? 0) + l.amount); }
  const years = [...byYear.entries()].sort((a, b) => a[0] - b[0]);
  const max = Math.max(1, ...years.map(([, v]) => v));
  return (
    <section class="property">
      <h3>Fastigheter</h3>
      {p.breach && <p class="notice warn" role="status">Lånevillkoren är brutna. Utan åtgärd tvingar långivarna fram en försäljning efter två kvartal.</p>}
      <dl class="keyfigs">
        <div><dt>Fastighetsvärde</dt><dd>{big(p.valueLocal)} {currency}</dd></div>
        <div><dt><Explain term="substansvarde">Substansvärde</Explain></dt><dd>{big(p.nav)} {currency}</dd></div>
        <div><dt><Explain term="belaningsgrad">Belåningsgrad</Explain></dt><dd class={p.ltv > p.ltvMax ? 'ned' : ''}>{share(p.ltv, 0)} <small>(högst {share(p.ltvMax, 0)})</small></dd></div>
        <div><dt><Explain term="rantetackningsgrad">Räntetäckningsgrad</Explain></dt><dd class={p.icr < p.icrMin ? 'ned' : ''}>{p.icr.toFixed(1).replace('.', ',')} ggr <small>(minst {p.icrMin.toFixed(1).replace('.', ',')})</small></dd></div>
        <div><dt><Explain term="direktavkastningskrav">Avkastningskrav</Explain></dt><dd>{p2(p.yieldReq)}</dd></div>
        <div><dt>Bunden ränta</dt><dd>{share(p.fixedShare, 0)} till {p2(p.fixedRate)}</dd></div>
        <div><dt>Snittränta</dt><dd>{p2(p.interestRate)}</dd></div>
      </dl>
      <h4>Lån som förfaller</h4>
      <ul class="ladder" aria-label="Förfallostege">
        {years.map(([y, v]) => (
          <li><span class="ladder-year">{y}</span><span class="ladder-bar" style={{ width: `${(v / max) * 100}%` }} /><span class="ladder-amt">{big(v)} {currency}</span></li>
        ))}
      </ul>
      <p class="hint">När räntan stiger höjs avkastningskravet och fastighetsvärdet faller. Lån som förfaller måste förlängas till dagens ränta – eller betalas om obligationsmarknaden är stängd.</p>
    </section>
  );
}
