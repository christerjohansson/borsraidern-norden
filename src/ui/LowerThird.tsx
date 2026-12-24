import { useEffect, useRef, useState } from 'preact/hooks';
import type { WorldView } from '../worker/protocol';
import { price as fmtPrice } from './format';

export interface TickerData { news: string[]; data: { label: string; value: string; change?: number }[] }

/** Innehållet i nyhetsremsan och kurstavlan, direkt från spelets data. */
export function buildTickerItems(view: WorldView): TickerData {
  const idx = view.index;
  const last = idx[idx.length - 1] ?? 0, prev = idx[idx.length - 2] ?? last;
  const data: TickerData['data'] = [{ label: 'NORDENINDEX', value: ((last / (idx[0] || 1)) * 1000).toFixed(1).replace('.', ','), change: prev ? last / prev - 1 : 0 }];
  const listed = view.companies.filter((c) => c.status === 'listed').sort((a, b) => b.marketCapSEK - a.marketCapSEK);
  for (const c of listed.slice(0, 40)) data.push({ label: c.ticker, value: fmtPrice(c.price), change: c.change1d });
  const movers = [...listed].sort((a, b) => Math.abs(b.change1d) - Math.abs(a.change1d)).slice(0, 8).filter((c) => !data.some((d) => d.label === c.ticker));
  for (const c of movers) data.push({ label: c.ticker, value: fmtPrice(c.price), change: c.change1d });
  data.push({ label: 'EUR/SEK', value: view.macro.fx.EUR.toFixed(3).replace('.', ',') }, { label: 'NOK/SEK', value: view.macro.fx.NOK.toFixed(3).replace('.', ',') }, { label: 'DKK/SEK', value: view.macro.fx.DKK.toFixed(3).replace('.', ',') });
  data.push({ label: 'STYRRÄNTA SE', value: `${(view.macro.rates.SE * 100).toFixed(2).replace('.', ',')} %` }, { label: 'NORGES BANK', value: `${(view.macro.rates.NO * 100).toFixed(2).replace('.', ',')} %` });
  data.push({ label: 'BRENT', value: `${view.macro.oil.toFixed(1).replace('.', ',')} USD` }, { label: 'GULD', value: `${Math.round(view.macro.gold).toLocaleString('sv-SE')} USD` });
  const news = view.news.slice(0, 12).map((n) => n.title);
  return { news: news.length ? news : ['Lugnt på Nordens börser'], data };
}

const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Rullande remsa som inte startar om när innehållet uppdateras. */
function Crawl({ children, speed, onWrap }: { children: preact.ComponentChildren; speed: number; onWrap?: () => void }) {
  const wrap = useRef(onWrap);
  wrap.current = onWrap;
  const track = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  useEffect(() => {
    if (REDUCED) return;
    let raf = 0, last = performance.now();
    const step = (t: number) => {
      const el = track.current;
      if (el) {
        offset.current -= (speed * (t - last)) / 1000;
        const half = el.scrollWidth / 2;
        if (half > 0 && -offset.current >= half) { offset.current = -((-offset.current) % half); wrap.current?.(); }
        el.style.transform = `translateX(${offset.current}px)`;
      }
      last = t;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [speed]);
  return <div class="crawl"><div class="crawl-track" ref={track}>{children}{!REDUCED && <span aria-hidden="true" class="crawl-copy">{children}</span>}</div></div>;
}

/**
 * Ordningen i remsorna låses medan de rullar och byts först när remsan har gått ett varv,
 * så att nya rubriker inte knuffar texten i sidled. Kurserna uppdateras löpande.
 */
export function LowerThird({ view }: { view: WorldView }) {
  const t = buildTickerItems(view);
  const latest = useRef(t);
  latest.current = t;
  const [order, setOrder] = useState(() => ({ news: t.news, labels: t.data.map((d) => d.label) }));
  const refresh = () => setOrder({ news: latest.current.news, labels: latest.current.data.map((d) => d.label) });
  const news = REDUCED ? t.news : order.news;
  const byLabel = new Map(t.data.map((d) => [d.label, d]));
  const data = REDUCED ? t.data : order.labels.map((l) => byLabel.get(l)).filter((d): d is TickerData['data'][number] => !!d);
  return (
    <section class="lower-third" aria-label="Nyhetsremsa och kurstavla">
      <div class="lt-row lt-news">
        <span class="lt-label">BÖRSPOSTEN <b>SENASTE NYTT</b></span>
        <Crawl speed={60} onWrap={refresh}>{news.map((n) => <span class="lt-item">◆ {n}</span>)}</Crawl>
      </div>
      <div class="lt-row lt-data">
        <span class="lt-label lt-live">LIVE</span>
        <Crawl speed={90} onWrap={refresh}>{data.map((d) => <span class="lt-item"><b>{d.label}</b> {d.value}{d.change !== undefined && <span class={d.change > 0 ? 'up' : d.change < 0 ? 'ned' : ''}> {d.change > 0 ? '▲' : d.change < 0 ? '▼' : '■'}{Math.abs(d.change * 100).toFixed(2).replace('.', ',')} %</span>}</span>)}</Crawl>
      </div>
    </section>
  );
}
