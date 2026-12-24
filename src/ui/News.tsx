import type { NewsItem } from '../engine/types';
import type { CompanyRow } from '../worker/protocol';
import { dateLabel } from '../worker/protocol';
import { pct, trend } from './format';

const TONE: Record<NewsItem['tone'], string> = { neutral: 'Nyhet', positiv: 'Positivt', negativ: 'Negativt', regel: 'Regler' };
export function News({ news, onSelect }: { news: NewsItem[]; onSelect: (id: string) => void }) {
  if (!news.length) return <p class="empty">Inga nyheter än.</p>;
  return (
    <section class="news">
      <h2>Nyheter</h2>
      <ul>
        {news.map((n) => (
          <li class={`tone-${n.tone}`}>
            <p class="news-meta">{dateLabel(n.day)} · {TONE[n.tone]}</p>
            <h3>{n.companyId ? <button type="button" class="link" onClick={() => onSelect(n.companyId!)}>{n.title}</button> : n.title}</h3>
            <p>{n.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Ticker({ companies, news }: { companies: CompanyRow[]; news: NewsItem[] }) {
  const movers = companies.filter((c) => c.status === 'listed' && c.list !== 'FirstNorth' && c.list !== 'Growth').sort((a, b) => Math.abs(b.change1d) - Math.abs(a.change1d)).slice(0, 14);
  const latest = news[0];
  return (
    <div class="ticker" aria-label="Kurstavla">
      <div class="ticker-track">
        {latest && <span class="ticker-news">{latest.title}</span>}
        {movers.map((c) => <span class="ticker-item">{c.ticker} <span class={trend(c.change1d)}>{pct(c.change1d)}</span></span>)}
      </div>
    </div>
  );
}
