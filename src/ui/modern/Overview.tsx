import { APP_NAME } from '../brand';
import { useState } from 'preact/hooks';
import { ReportCalendar } from '../ReportCalendar';
import type { WorldView } from '../../worker/protocol';
import { kr, share, meOf } from '../format';
import { Icon } from './icons';
import { Sparkline, AreaChart } from './charts';

const pctPill = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1).replace('.', ',')} %`;
const dayLabel = (d: number) => `År ${Math.floor(d / 252) + 1} K${Math.floor((d % 252) / 63) + 1}`;
type Period = '1' | '3' | 'alla';

function Kpi({ icon, title, sub, value, delta, spark, bar, tone }: { icon: string; title: string; sub: string; value: string; delta?: number; spark?: number[]; bar?: number; tone?: 'up' | 'down' | 'warn' }) {
  return (
    <article class="mx-card mx-kpi">
      <header>
        <span class="mx-kpi-icon"><Icon name={icon} /></span>
        <div><h3>{title}</h3><p>{sub}</p></div>
      </header>
      <div class="mx-kpi-body">
        <strong class="mx-kpi-value">{value}</strong>
        {delta !== undefined && <span class={`mx-pill ${delta >= 0 ? 'mx-pill-up' : 'mx-pill-down'}`}>{pctPill(delta)} {delta >= 0 ? '↑' : '↓'}</span>}
        {spark && <Sparkline values={spark} />}
        {bar !== undefined && <span class={`mx-minibar mx-minibar-${tone ?? 'up'}`} aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, bar * 100))}%` }} /></span>}
      </div>
    </article>
  );
}

/** Översikten: nyckeltal, förmögenhet mot index, ditt konto och senaste affärerna. */
export function Overview({ view, onSelect, onGo }: { view: WorldView; onSelect: (id: string) => void; onGo: (page: string) => void }) {
  const [period, setPeriod] = useState<Period>('alla');
  const me = view.players.find((p) => p.id === meOf(view)) ?? view.players.find((p) => p.isHuman)!;
  const l = view.learning;
  const af = view.myAccounts.find((a) => a.type === 'AF');
  const hh = l.history.me, ih = l.history.index;
  const prevWorth = hh.length > 1 ? hh[hh.length - 2] : me.netWorthSEK;
  const s = view.supervision;
  // Period: andel av historiken (som är nedsamplad till högst 200 punkter).
  const days = l.historyDays;
  const frac = period === 'alla' ? 1 : Math.min(1, (Number(period) * 252) / Math.max(1, days));
  const from = Math.max(0, Math.floor(hh.length * (1 - frac)));
  const meS = hh.slice(from), ixS = ih.slice(from);
  const norm = (xs: number[]) => (xs.length && xs[0] > 0 ? xs.map((x) => (x / xs[0]) * 100) : xs);
  const labels = meS.map((_, i) => dayLabel(view.day - days + 1 + Math.round(((from + i) / Math.max(1, hh.length - 1)) * (days - 1))));
  const cardNo = [0, 1, 2, 3].map((i) => String((Math.abs(view.config.seed) * (7919 + i * 104729) + 4711 * i) % 10000).padStart(4, '0')).join(' ');
  const heatTone = s.heat >= 55 ? 'down' : s.heat >= 30 ? 'warn' : 'up';
  return (
    <div class="mx-overview">
      {l.activeChain && (
        <button type="button" class="mx-alert" onClick={() => onGo('borsposten')}>
          <Icon name="borsposten" /> <span>Historisk kris pågår: <strong>{l.activeChain.title}</strong> ({l.activeChain.era}). Läs Börsposten.</span>
        </button>
      )}
      <section class="mx-kpis">
        <Kpi icon="portfolj" title="Förmögenhet" sub="Alla dina konton" value={kr(me.netWorthSEK)} delta={prevWorth > 0 ? me.netWorthSEK / prevWorth - 1 : 0} spark={hh.slice(-60)} />
        <Kpi icon="marknad" title="NORDENINDEX" sub={new Set(view.companies.map((c) => c.country)).size > 1 ? 'Nordens börser' : 'Stockholmsbörsen'} value={view.indexLevel.toFixed(0)} delta={view.indexChange1d} spark={view.index.slice(-60)} />
        <Kpi icon="rantor" title="Kassa" sub={af && af.loanSEK > 0 ? `Lån ${kr(af.loanSEK)}, belåning ${Number.isFinite(af.ltv) ? share(af.ltv) : '–'}` : 'AF-konto, inga lån'} value={kr(af?.cashSEK ?? 0)} bar={af && af.maxLtv > 0 && Number.isFinite(af.ltv) ? af.ltv / af.maxLtv : 0} tone={af?.marginCall ? 'down' : 'up'} />
        <Kpi icon="tillsyn" title="Tillsyn" sub="Finansinspektionens intresse" value={`${s.heat.toFixed(0)} / 100`} bar={s.heat / 100} tone={heatTone} />
      </section>

      <section class="mx-row">
        <article class="mx-card mx-chartcard">
          <header class="mx-cardhead">
            <h2>Förmögenhet mot index</h2>
            <p class="mx-legend"><span><i class="dot-green" />Du</span><span><i class="dot-grey" />NORDENINDEX</span></p>
            <label class="mx-select"><span class="sr-only">Period</span>
              <select value={period} onChange={(e) => setPeriod((e.target as HTMLSelectElement).value as Period)}>
                <option value="1">1 år</option><option value="3">3 år</option><option value="alla">Hela spelet</option>
              </select>
            </label>
          </header>
          <AreaChart labels={labels} format={(v) => v.toFixed(0)} series={[{ name: 'Du', values: norm(meS), color: 'var(--mx-green)', fill: true }, { name: 'NORDENINDEX', values: norm(ixS), color: 'var(--mx-muted)' }]} />
          <p class="mx-foot">Båda serierna startar på 100 i början av perioden.</p>
        </article>

        <article class="mx-card mx-account">
          <header class="mx-cardhead"><div><h2>Mitt konto</h2><p>{view.myAccounts.length} konton totalt</p></div></header>
          <div class="mx-bankcard">
            <p class="mx-bankcard-top"><span>{APP_NAME}</span><strong>AF</strong></p>
            <p class="mx-bankcard-no">{cardNo}</p>
            <p class="mx-bankcard-bottom"><span><small>Kontohavare</small>{me.name}</span><span><small>Värde</small>{kr(af?.valueSEK ?? 0)}</span></p>
          </div>
          <p class="mx-limit-label">Belåningsutrymme</p>
          <p class="mx-limit"><strong>{kr(af?.borrowRoom ?? 0)}</strong>
            <span class="mx-progress" aria-label="Använd belåning"><i style={{ width: `${af && af.maxLtv > 0 && Number.isFinite(af.ltv) ? Math.min(100, (af.ltv / af.maxLtv) * 100) : 0}%` }} /></span>
          </p>
          <button type="button" class="mx-btn-ghost" onClick={() => onGo('portfolj')}>Visa portföljen</button>
        </article>
      </section>

      <article class="mx-card"><ReportCalendar rows={view.reportCalendar} day={view.day} onSelect={onSelect} /></article>

      <article class="mx-card">
        <header class="mx-cardhead"><h2>Senaste affärer</h2><button type="button" class="mx-btn-ghost" onClick={() => onGo('marknad')}>Till marknaden</button></header>
        {l.recentTrades.length === 0 ? <p class="empty">Inga affärer än. Börja med att välja ett bolag i Marknad.</p> : (
          <table class="mx-table">
            <thead><tr><th>Bolag</th><th>Datum</th><th class="num">Antal</th><th class="num">Belopp</th><th>Status</th></tr></thead>
            <tbody>
              {l.recentTrades.map((t) => (
                <tr>
                  <td><button type="button" class="link mx-strong" onClick={() => onSelect(t.companyId)}>{t.companyName}</button><small>{t.qty > 0 ? 'Köp' : 'Sälj'}</small></td>
                  <td>{dayLabel(t.day)}<small>Dag {t.day}</small></td>
                  <td class="num">{Math.abs(t.qty).toLocaleString('sv-SE')}</td>
                  <td class={`num ${t.qty > 0 ? '' : 'up'}`}>{t.qty > 0 ? '−' : '+'}{(Math.abs(t.qty) * t.price).toLocaleString('sv-SE', { maximumFractionDigits: 0 })} {t.currency}</td>
                  <td><span class="mx-pill mx-pill-up">Genomförd</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </article>
    </div>
  );
}
