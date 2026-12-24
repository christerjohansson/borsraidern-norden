import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Country } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { CITY_MAPS, MAP_W, MAP_H, type Poly } from '../media/maps';
import { placeAll } from '../media/hq';
import { ALL_COMPANIES } from '../data/companies';
import { SECTOR_BY_ID } from '../data/sectors';
import { big, pct, price, trend } from './format';

const HQ = placeAll(ALL_COMPANIES);
const pts = (p: Poly) => p.reduce((s, v, i) => s + (i % 2 ? `,${v} ` : `${v}`), '');
const CAPITALS: Country[] = ['SE', 'FI', 'DK', 'NO', 'IS'];

/** Lekfull stadskarta med bolagens huvudkontor. */
export function CityMapView({ view, selectedId, onSelect }: { view: WorldView; selectedId?: string; onSelect: (id: string) => void }) {
  const defaultCountry = useMemo<Country>(() => {
    const sel = view.companies.find((c) => c.id === selectedId);
    if (sel) return sel.country;
    const tally = new Map<Country, number>();
    for (const c of view.companies) if (c.myQty > 0) tally.set(c.country, (tally.get(c.country) ?? 0) + c.myQty * c.price * c.fxToSEK);
    return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'SE';
  }, [selectedId]);
  const [country, setCountry] = useState<Country>(defaultCountry);
  const [vb, setVb] = useState({ x: 0, y: 0, w: MAP_W, h: MAP_H });
  const [open, setOpen] = useState<string | undefined>(selectedId);
  const [onlyMine, setOnlyMine] = useState(false);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => { setCountry(defaultCountry); setOpen(selectedId); }, [selectedId]);
  useEffect(() => { setVb({ x: 0, y: 0, w: MAP_W, h: MAP_H }); }, [country]);
  const map = CITY_MAPS[country];
  const companies = view.companies.filter((c) => c.country === country && c.status !== 'bankrupt' && (!onlyMine || c.myQty !== 0 || c.controllerId === 'p'));
  const maxCap = Math.max(...companies.map((c) => c.marketCapSEK), 1);
  const colorOf = new Map(view.players.map((p) => [p.id, p.color]));
  const card = view.companies.find((c) => c.id === open);
  const cardHq = card ? HQ.get(card.id) : undefined;

  const toMap = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: vb.x + ((e.clientX - r.left) / r.width) * vb.w, y: vb.y + ((e.clientY - r.top) / r.height) * vb.h };
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = toMap(e);
    const k = e.deltaY > 0 ? 1.15 : 1 / 1.15;
    const w = Math.min(MAP_W, Math.max(150, vb.w * k)), h = (w * MAP_H) / MAP_W;
    setVb({ x: Math.max(0, Math.min(MAP_W - w, p.x - ((p.x - vb.x) * w) / vb.w)), y: Math.max(0, Math.min(MAP_H - h, p.y - ((p.y - vb.y) * h) / vb.h)), w, h });
  };

  return (
    <div class="citymap">
      <div class="citymap-bar">
        <div role="group" aria-label="Stad">{CAPITALS.map((c) => <button type="button" aria-pressed={c === country} onClick={() => { setCountry(c); setOpen(undefined); }}>{CITY_MAPS[c].city}</button>)}</div>
        <label class="check"><input type="checkbox" checked={onlyMine} onChange={() => setOnlyMine(!onlyMine)} /> Bara mina bolag</label>
        <button type="button" onClick={() => setVb({ x: 0, y: 0, w: MAP_W, h: MAP_H })}>Visa hela staden</button>
      </div>
      <svg ref={svg} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} role="img" aria-label={`Karta över ${map.city} med bolagens huvudkontor`} class="citymap-svg"
        onWheel={onWheel as never}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y }; }}
        onPointerMove={(e) => { if (!drag.current || !svg.current) return; const r = svg.current.getBoundingClientRect(); const dx = ((e.clientX - drag.current.x) / r.width) * vb.w, dy = ((e.clientY - drag.current.y) / r.height) * vb.h; setVb({ ...vb, x: Math.max(0, Math.min(MAP_W - vb.w, drag.current.vx - dx)), y: Math.max(0, Math.min(MAP_H - vb.h, drag.current.vy - dy)) }); }}
        onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }}>
        <defs>
          <pattern id="waves" width="24" height="12" patternUnits="userSpaceOnUse"><path d="M0 6c4-4 8-4 12 0s8 4 12 0" fill="none" stroke="#7fa3b8" stroke-width="1" /></pattern>
          <pattern id="trees" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="2.4" fill="#7c9a5c" /></pattern>
        </defs>
        <rect width={MAP_W} height={MAP_H} fill="#efe3c9" />
        {map.water.map((p) => <><polygon points={pts(p)} fill="#b9d1dc" /><polygon points={pts(p)} fill="url(#waves)" /></>)}
        {map.islands.map((p) => <polygon points={pts(p)} fill="#efe3c9" stroke="#c9b48f" />)}
        {map.parks.map((p) => <><polygon points={pts(p.poly)} fill="#cbd8a8" /><polygon points={pts(p.poly)} fill="url(#trees)" /></>)}
        {map.districts.map((d) => <text x={d.box[0] + d.box[2] / 2} y={d.box[1] - 4} class="map-district" text-anchor="middle">{d.name.toUpperCase()}</text>)}
        {map.streets.map((s) => (
          <g><polyline points={pts(s.line)} fill="none" stroke="#fffaf0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" /><polyline points={pts(s.line)} fill="none" stroke="#c9a77a" stroke-width="1" stroke-dasharray="6 5" />
            <text x={s.line[2] ?? s.line[0]} y={(s.line[3] ?? s.line[1]) - 7} class="map-street" text-anchor="middle">{s.name}</text></g>
        ))}
        {map.waterLabels.map((l) => <text x={l.x} y={l.y} class="map-water" text-anchor="middle">{l.name}</text>)}
        {companies.map((c) => {
          const h = HQ.get(c.id);
          if (!h) return null;
          const r = 3.5 + 9 * Math.sqrt(c.marketCapSEK / maxCap);
          const owner = c.controllerId ? colorOf.get(c.controllerId) ?? '#f6ad55' : undefined;
          return (
            <g class={`hq ${c.id === open ? 'open' : ''}`} role="button" tabIndex={0} aria-label={`${c.name}, ${h.address}`}
              onClick={(e) => { e.stopPropagation(); setOpen(c.id); }} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(c.id); }}>
              <circle cx={h.x} cy={h.y} r={r + (c.id === open ? 4 : 0)} fill={owner ?? SECTOR_BY_ID[c.sector].farg} stroke={c.myQty ? '#f6ad55' : '#fffaf0'} stroke-width={c.myQty ? 3 : 1.5} />
              {r > 7 && <text x={h.x} y={h.y + r + 11} class="map-ticker" text-anchor="middle">{c.ticker}</text>}
            </g>
          );
        })}
      </svg>
      {card && cardHq && (
        <aside class="hq-card" aria-label={`Fakta om ${card.name}`}>
          <button type="button" class="explain-close" aria-label="Stäng" onClick={() => setOpen(undefined)}>×</button>
          <h3>{card.name}</h3>
          <p class="meta">{card.ticker} · {SECTOR_BY_ID[card.sector].namn}</p>
          <p><small>Huvudkontor:</small> {cardHq.address}, {cardHq.city}{!cardHq.real && <em class="q-fiktiv"> (fiktiv adress)</em>}</p>
          <dl>
            <div><dt>Kurs</dt><dd>{price(card.price)} {card.currency} <span class={trend(card.change1d)}>{pct(card.change1d)}</span></dd></div>
            <div><dt>1 år</dt><dd class={trend(card.change1y)}>{pct(card.change1y, 0)}</dd></div>
            <div><dt>Börsvärde</dt><dd>{big(card.marketCapSEK)} kr</dd></div>
            <div><dt>P/E</dt><dd>{card.pe === null ? '–' : card.pe.toFixed(1).replace('.', ',')}</dd></div>
            <div><dt>Uppsida</dt><dd class={trend(card.upside)}>{pct(card.upside, 0)}</dd></div>
            <div><dt>Ägs av dig</dt><dd>{card.myQty ? card.myQty.toLocaleString('sv-SE') : '–'}</dd></div>
          </dl>
          <button type="button" class="primary" onClick={() => onSelect(card.id)}>Öppna bolaget</button>
        </aside>
      )}
    </div>
  );
}
