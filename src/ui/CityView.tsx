import { useEffect, useRef, useState } from 'preact/hooks';
import type { WorldView } from '../worker/protocol';
import type { City } from '../scene/City';
import { big, pct, trend } from './format';

/** Monterar 3D-staden. Three.js laddas först när komponenten visas. */
export function CityView({ view, selectedId, onSelect }: { view: WorldView; selectedId?: string; onSelect: (id: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const city = useRef<City | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(view);
  latest.current = view;

  useEffect(() => {
    let alive = true;
    import('../scene/City').then(({ City }) => {
      if (!alive || !canvas.current) return;
      try {
        const c = new City(canvas.current);
        c.onSelect(onSelect);
        c.onHover((id, x, y) => setHover(id ? { id, x, y } : null));
        c.update(latest.current, selectedId);
        city.current = c;
      } catch { setFailed(true); }
    });
    return () => { alive = false; city.current?.dispose(); city.current = null; };
  }, []);
  useEffect(() => { city.current?.update(view, selectedId); }, [view, selectedId]);
  useEffect(() => { if (selectedId) city.current?.focus(selectedId); }, [selectedId]);

  const h = hover && view.companies.find((c) => c.id === hover.id);
  return (
    <div class="city">
      {failed ? <p class="city-fallback">3D-vyn kunde inte startas i den här webbläsaren (WebGL saknas). Resten av spelet fungerar som vanligt.</p> : <canvas ref={canvas} aria-label="3D-stad där varje torn är ett börsbolag. Klicka på ett torn för att öppna bolaget." />}
      {h && hover && (
        <div class="city-tip" style={{ left: `${hover.x + 14}px`, top: `${hover.y + 14}px` }}>
          <strong>{h.name}</strong> {big(h.marketCapSEK)} kr <span class={trend(h.change1d)}>{pct(h.change1d)}</span>
        </div>
      )}
      <p class="city-help">Dra för att rotera · scrolla för att zooma · klicka på ett torn</p>
    </div>
  );
}
