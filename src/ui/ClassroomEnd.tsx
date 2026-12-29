import type { WorldView } from '../worker/protocol';
import { kr, meOf } from './format';

/** Raden som visar att spelet är ett klassrumsspel, med knappen för resultatfilen. */
export function ClassroomBar({ view, onDownload }: { view: WorldView; onDownload: () => void }) {
  const cr = view.config.classroom;
  if (!cr) return null;
  return (
    <p class="classroom-bar"><span>Klassrumsspel · slutar år {cr.years}</span> <button type="button" class="link" onClick={onDownload}>Ladda ner resultat</button></p>
  );
}

/** Slutdialogen när klassrumsspelet har nått sin längd. */
export function ClassroomEnd({ view, onDownload }: { view: WorldView; onDownload: () => void }) {
  const cr = view.config.classroom;
  if (!cr || view.status !== 'slut') return null;
  const me = view.players.find((p) => p.id === meOf(view));
  return (
    <div class="dialog-backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Klassrumsspelet är slut">
        <h2>Klassrumsspelet är slut</h2>
        <p>Efter {cr.years} år är din förmögenhet {kr(me?.netWorthSEK ?? 0)}.</p>
        <p class="hint">Ladda ner resultatfilen och lämna in den till din lärare. Läraren spelar om dina beslut för att kontrollera resultatet.</p>
        <div class="actions"><button type="button" class="primary" onClick={onDownload}>Ladda ner resultat</button></div>
      </div>
    </div>
  );
}
