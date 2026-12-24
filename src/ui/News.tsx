import type { NewsItem } from '../engine/types';
import { dateLabel } from '../worker/protocol';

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
