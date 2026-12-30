import { RoomRoster } from './RoomRoster';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Country } from '../engine/types';
import type { WorldView } from '../worker/protocol';
import { Newspaper } from './Newspaper';
import { PictureView } from './PictureView';
import { NordicMap } from './NordicMap';

type Mode = 'tidning' | 'bild' | 'karta';
const MODES: { id: Mode; label: string }[] = [{ id: 'tidning', label: 'Tidning' }, { id: 'bild', label: 'Bilder' }, { id: 'karta', label: 'Karta' }];
const CYCLE_MS = 15000;
const PAUSE_MS = 60000;
const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Vänstervyn: växlar mellan Börsposten, bilder och Nordenkartan. */
export function LeftPane({ view, onSelect, onOpenCountry }: { view: WorldView; onSelect: (id: string) => void; onOpenCountry: (c: Country) => void }) {
  const [mode, setMode] = useState<Mode>('tidning');
  const [auto, setAuto] = useState(!REDUCED);
  const [pic, setPic] = useState(0);
  const pausedUntil = useRef(0);
  const hover = useRef(false);
  const root = useRef<HTMLElement>(null);
  const modesRef = useRef(MODES);
  const pause = () => { pausedUntil.current = Date.now() + PAUSE_MS; };
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      const focused = root.current && document.activeElement && root.current.contains(document.activeElement) && document.activeElement !== document.body;
      if (hover.current || focused || Date.now() < pausedUntil.current) return;
      setMode((m) => { const list = modesRef.current; const i = list.findIndex((x) => x.id === m); if (m === 'bild') setPic((p) => p + 1); return list[(i + 1) % list.length].id; });
    }, CYCLE_MS);
    return () => clearInterval(t);
  }, [auto]);
  const choose = (m: Mode) => { setMode(m); pause(); if (m === 'bild') setPic((p) => p + 1); };
  // Kartläget behövs bara när bolagen finns i flera länder (webbversionen har bara Sverige).
  const modes = new Set(view.companies.map((c) => c.country)).size > 1 ? MODES : MODES.filter((m) => m.id !== 'karta');
  modesRef.current = modes;
  return (
    <section class="leftpane" ref={root}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') hover.current = true; }} onPointerLeave={() => { hover.current = false; }}
      onPointerDown={pause} onWheel={pause} onFocusIn={pause} onKeyDown={pause}>
      <nav class="lp-tabs" role="tablist" aria-label="Vy">
        {modes.map((m) => <button type="button" role="tab" aria-selected={mode === m.id} onClick={() => choose(m.id)}>{m.label}</button>)}
        <label class="check lp-auto"><input type="checkbox" checked={auto} onChange={() => setAuto(!auto)} /> Växla automatiskt</label>
      </nav>
      <RoomRoster view={view} class="mx-roster lp-roster" />
      <div class="lp-body">
        {mode === 'tidning' && <Newspaper view={view} onSelect={onSelect} />}
        {mode === 'bild' && <PictureView view={view} index={pic} onSelect={onSelect} />}
        {mode === 'karta' && <div class="lp-map"><NordicMap companies={view.companies} onOpenCountry={onOpenCountry} /></div>}
      </div>
    </section>
  );
}
