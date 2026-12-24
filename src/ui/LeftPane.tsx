import { useEffect, useRef, useState } from 'preact/hooks';
import type { WorldView } from '../worker/protocol';
import { Newspaper } from './Newspaper';
import { PictureView } from './PictureView';
import { CityMapView } from './CityMapView';

type Mode = 'tidning' | 'bild' | 'karta';
const MODES: { id: Mode; label: string }[] = [{ id: 'tidning', label: 'Tidning' }, { id: 'bild', label: 'Bilder' }, { id: 'karta', label: 'Karta' }];
const CYCLE_MS = 15000;

/** Vänstervyn: växlar mellan Börsposten, bilder och stadskarta. */
export function LeftPane({ view, selectedId, onSelect }: { view: WorldView; selectedId?: string; onSelect: (id: string) => void }) {
  const [mode, setMode] = useState<Mode>('tidning');
  const [auto, setAuto] = useState(true);
  const [pic, setPic] = useState(0);
  const pausedUntil = useRef(0);
  const hover = useRef(false);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      if (hover.current || Date.now() < pausedUntil.current) return;
      setMode((m) => { const i = MODES.findIndex((x) => x.id === m); if (m === 'bild') setPic((p) => p + 1); return MODES[(i + 1) % MODES.length].id; });
    }, CYCLE_MS);
    return () => clearInterval(t);
  }, [auto]);
  useEffect(() => { if (selectedId) { setMode('karta'); pausedUntil.current = Date.now() + 60000; } }, [selectedId]);
  const choose = (m: Mode) => { setMode(m); pausedUntil.current = Date.now() + 60000; if (m === 'bild') setPic((p) => p + 1); };
  return (
    <section class="leftpane" onPointerEnter={() => { hover.current = true; }} onPointerLeave={() => { hover.current = false; }}>
      <nav class="lp-tabs" role="tablist" aria-label="Vy">
        {MODES.map((m) => <button type="button" role="tab" aria-selected={mode === m.id} onClick={() => choose(m.id)}>{m.label}</button>)}
        <label class="check lp-auto"><input type="checkbox" checked={auto} onChange={() => setAuto(!auto)} /> Växla automatiskt</label>
      </nav>
      <div class="lp-body">
        {mode === 'tidning' && <Newspaper view={view} onSelect={onSelect} />}
        {mode === 'bild' && <PictureView view={view} index={pic} onSelect={onSelect} />}
        {mode === 'karta' && <CityMapView view={view} selectedId={selectedId} onSelect={onSelect} />}
      </div>
    </section>
  );
}
