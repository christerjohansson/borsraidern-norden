import { useMemo, useState } from 'preact/hooks';
import type { CompanyRow } from '../worker/protocol';
import { SECTORS, SECTOR_BY_ID } from '../data/sectors';
import { COUNTRY_NAMES, LIST_NAMES, LIST_SHORT, big, pct, price, trend } from './format';
import { Explain } from './Explain';

type SortKey = 'marketCapSEK' | 'change1d' | 'change1y' | 'pe' | 'yieldPct' | 'upside' | 'name';
export type Preset = 'alla' | 'bevakade' | 'belaning' | 'lagpe' | 'direktavk' | 'fiktiva';
export const PRESETS: { id: Preset; label: string; test: (c: CompanyRow) => boolean }[] = [
  { id: 'alla', label: 'Alla bolag', test: () => true },
  { id: 'bevakade', label: 'Bevakade', test: (c) => c.watched },
  { id: 'belaning', label: 'Hög belåning och fallande kurs', test: (c) => (c.leverage === null || c.leverage > 4) && c.change1y < -0.2 },
  { id: 'lagpe', label: 'Låg P/E (under 10)', test: (c) => c.pe !== null && c.pe < 10 },
  { id: 'direktavk', label: 'Hög direktavkastning (över 5 %)', test: (c) => c.yieldPct > 5 },
  { id: 'fiktiva', label: 'Påhittade bolag', test: (c) => c.fictional },
];
export function Market({ companies, onSelect, selectedId, onWatch, initialCountry = 'alla' }: { companies: CompanyRow[]; onSelect: (id: string) => void; selectedId?: string; onWatch?: (id: string, on: boolean) => void; initialCountry?: string }) {
  const [preset, setPreset] = useState<Preset>('alla');
  const [country, setCountry] = useState(initialCountry);
  const [list, setList] = useState('alla');
  const [sector, setSector] = useState('alla');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('marketCapSEK');
  const [desc, setDesc] = useState(true);
  const [onlyMine, setOnlyMine] = useState(false);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const r = companies.filter((c) => (country === 'alla' || c.country === country) && (list === 'alla' || c.list === list) && (sector === 'alla' || c.sector === sector)
      && (!needle || c.name.toLowerCase().includes(needle) || c.ticker.toLowerCase().includes(needle)) && (!onlyMine || c.myQty !== 0) && c.status !== 'bankrupt'
      && PRESETS.find((p) => p.id === preset)!.test(c));
    const val = (c: CompanyRow) => (sort === 'name' ? c.name : (c[sort] ?? -Infinity)) as number | string;
    return r.sort((a, b) => { const x = val(a), y = val(b); const cmp = typeof x === 'string' ? x.localeCompare(y as string, 'sv') : (x as number) - (y as number); return desc ? -cmp : cmp; });
  }, [companies, country, list, sector, q, sort, desc, onlyMine, preset]);

  const head = (k: SortKey, label: preact.ComponentChildren, cls = 'num') => (
    <th class={cls} aria-sort={sort === k ? (desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => { if (sort === k) setDesc(!desc); else { setSort(k); setDesc(k !== 'name'); } }}>{label}</button>
    </th>
  );

  // Bara länder som har bolag i spelet (webbversionen har bara Sverige).
  const countries = [...new Set(companies.map((c) => c.country as string))];
  return (
    <section class="market">
      <div class="filters">
        <input type="search" placeholder="Sök bolag eller kortnamn" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Sök bolag" />
        {countries.length > 1 && <select aria-label="Land" value={country} onChange={(e) => setCountry((e.target as HTMLSelectElement).value)}>
          <option value="alla">Hela Norden</option>
          {Object.entries(COUNTRY_NAMES).filter(([k]) => countries.includes(k)).map(([k, v]) => <option value={k}>{v}</option>)}
        </select>}
        <select aria-label="Lista" value={list} onChange={(e) => setList((e.target as HTMLSelectElement).value)}>
          <option value="alla">Alla listor</option>
          {Object.entries(LIST_NAMES).map(([k, v]) => <option value={k}>{v}</option>)}
        </select>
        <select aria-label="Bransch" value={sector} onChange={(e) => setSector((e.target as HTMLSelectElement).value)}>
          <option value="alla">Alla branscher</option>
          {SECTORS.map((s) => <option value={s.id}>{s.namn}</option>)}
        </select>
        <select aria-label="Filter" value={preset} onChange={(e) => setPreset((e.target as HTMLSelectElement).value as Preset)}>
          {PRESETS.map((p) => <option value={p.id}>{p.label}</option>)}
        </select>
        <label class="check"><input type="checkbox" checked={onlyMine} onChange={() => setOnlyMine(!onlyMine)} /> Mina innehav</label>
      </div>
      <p class="count">{rows.length} bolag</p>
      <div class="table-wrap">
        <table class="grid">
          <thead>
            <tr>
              {head('name', 'Bolag', 'txt')}
              <th class="txt">Lista</th>
              <th class="num">Kurs</th>
              {head('change1d', 'Idag')}
              {head('change1y', '1 år')}
              {head('marketCapSEK', <Explain term="borsvarde">Börsvärde</Explain>)}
              {head('pe', <Explain term="pe">P/E</Explain>)}
              {head('yieldPct', <Explain term="direktavkastning">Dir.avk.</Explain>)}
              {head('upside', <Explain term="uppsida">Uppsida</Explain>)}
              <th class="txt"><Explain term="datakvalitet">Data</Explain></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} class={c.id === selectedId ? 'selected' : ''} onClick={() => onSelect(c.id)}>
                <td class="txt">
                  {onWatch && <button type="button" class={c.watched ? 'star on' : 'star'} aria-pressed={c.watched} aria-label={c.watched ? `Sluta bevaka ${c.name}` : `Bevaka ${c.name}`} onClick={(e) => { e.stopPropagation(); onWatch(c.id, !c.watched); }}>★</button>}
                  <button type="button" class="link" onClick={(e) => { e.stopPropagation(); onSelect(c.id); }}>
                    <span data-testid="bolagsnamn">{c.name}</span>
                  </button>
                  {c.fictional && <span class="tag tag-fiktiv">påhittat bolag</span>}
                  <small>{c.ticker} · {SECTOR_BY_ID[c.sector].namn}{c.status === 'delisted' ? ' · avnoterad' : ''}{c.myQty ? ` · du äger ${c.myQty.toLocaleString('sv-SE')}` : ''}</small>
                </td>
                <td class="txt nowrap"><span class={`flag flag-${c.country}`}>{c.country}</span> {LIST_SHORT[c.list]}</td>
                <td class="num">{price(c.price)} <small>{c.currency}</small></td>
                <td class={`num ${trend(c.change1d)}`}>{pct(c.change1d)}</td>
                <td class={`num ${trend(c.change1y)}`}>{pct(c.change1y, 0)}</td>
                <td class="num">{big(c.marketCapSEK)}</td>
                <td class="num">{c.pe === null ? '–' : c.pe.toFixed(1).replace('.', ',')}</td>
                <td class="num">{c.yieldPct.toFixed(1).replace('.', ',')} %</td>
                <td class={`num ${trend(c.upside)}`}>{c.status === 'listed' ? pct(c.upside, 0) : '–'}</td>
                <td class={`txt quality q-${c.dataQuality}`}>{c.dataQuality}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
